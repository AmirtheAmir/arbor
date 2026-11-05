import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import { gzipSync } from "node:zlib";

// Resolve the application's alias for this module's extractor dependency.
const hook = registerHooks({ resolve(specifier, context, next) {
  return next(specifier.startsWith("@/")
    ? new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href : specifier, context);
} });
const { fetchRepositoryArchive, RepositoryArchiveTimeoutError } = await import(
  "../src/components/organisms/RepositoryInput/github/fetchRepositoryArchive.ts"
);
hook.deregister();

const repository = { owner: "example", name: "project", defaultBranch: "feature/slow branch" };
const selected = new Set(["src/main.ts"]);

function archive() {
  const content = Buffer.from("export const ready = true;");
  const header = Buffer.alloc(512);
  header.write("project-main/src/main.ts");
  header.write(`${content.length.toString(8).padStart(11, "0")}\0`, 124, 12, "ascii");
  header.write("0", 156, 1, "ascii");
  return gzipSync(Buffer.concat([header, content, Buffer.alloc(512 - content.length), Buffer.alloc(1024)]));
}

function deadlines(context, configured = {}) {
  for (const name of ["ARBOR_ARCHIVE_TIMEOUT_MS", "ARBOR_ARCHIVE_IDLE_TIMEOUT_MS"]) {
    const previous = process.env[name];
    if (configured[name] === undefined) delete process.env[name];
    else process.env[name] = configured[name];
    context.after(() => {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    });
  }
  const timers = [];
  context.mock.method(globalThis, "setTimeout", (callback, delay) => {
    const timer = { callback, delay, refreshCount: 0, cleared: false,
      refresh() { this.refreshCount += 1; return this; } };
    timers.push(timer);
    return timer;
  });
  context.mock.method(globalThis, "clearTimeout", (timer) => { timer.cleared = true; });
  return timers;
}

test("downloads directly from codeload with a longer total deadline and refreshed progress deadline", async (context) => {
  const timers = deadlines(context);
  context.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url, "https://codeload.github.com/example/project/tar.gz/refs/heads/feature/slow%20branch");
    return new Response(archive());
  });
  const result = await fetchRepositoryArchive(repository, selected);
  assert.deepEqual(result.sourceFiles, [{ path: "src/main.ts", content: "export const ready = true;" }]);
  assert.deepEqual(timers.map(({ delay }) => delay), [120000, 30000]);
  assert.ok(timers[1].refreshCount >= 2, "both the response and body progress refresh the stall deadline");
  assert.ok(timers.every(({ cleared }) => cleared));
});

test("reports a stalled response with its stage and received byte count", async (context) => {
  const timers = deadlines(context);
  context.mock.method(globalThis, "fetch", (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  }));
  const pending = fetchRepositoryArchive(repository, selected);
  timers[1].callback();
  await assert.rejects(pending, (error) => error instanceof RepositoryArchiveTimeoutError &&
    error.name === "AbortError" && /waiting for GitHub.*no download progress for 30s.*received 0 compressed bytes/.test(error.message));
  assert.ok(timers.every(({ cleared }) => cleared));
});

for (const [deadline, message] of [[1, /no download progress for 30s/], [0, /total limit 120s/]]) {
  test(`cancels an unfinished archive stream at the ${deadline ? "idle" : "total"} deadline`, async (context) => {
    const timers = deadlines(context);
    let cancelled = false;
    context.mock.method(globalThis, "fetch", async () => new Response(new ReadableStream({
      start(controller) { controller.enqueue(archive().subarray(0, 10)); },
      cancel() { cancelled = true; },
    })));
    const pending = fetchRepositoryArchive(repository, selected);
    for (let step = 0; step < 20 && timers[1].refreshCount < 2; step += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    assert.ok(timers[1].refreshCount >= 2);
    timers[deadline].callback();
    await assert.rejects(pending, (error) => error instanceof RepositoryArchiveTimeoutError &&
      message.test(error.message) && /received 10 compressed bytes/.test(error.message));
    assert.ok(cancelled);
    assert.ok(timers.every(({ cleared }) => cleared));
  });
}

test("keeps size limits and upstream errors distinct from timeouts", async (context) => {
  const timers = deadlines(context);
  const fetchMock = context.mock.method(globalThis, "fetch", async () => new Response("", {
    headers: { "Content-Length": String(33 * 1024 * 1024) },
  }));
  await assert.rejects(fetchRepositoryArchive(repository, selected), /download-size limit/);
  fetchMock.mock.mockImplementation(async () => { throw new Error("Network unavailable"); });
  await assert.rejects(fetchRepositoryArchive(repository, selected), (error) =>
    error.name === "Error" && error.message === "Network unavailable");
  assert.ok(timers.every(({ cleared }) => cleared));
});

test("accepts bounded timeout configuration without allowing invalid values to disable deadlines", async (context) => {
  const timers = deadlines(context, { ARBOR_ARCHIVE_TIMEOUT_MS: "180000", ARBOR_ARCHIVE_IDLE_TIMEOUT_MS: "0" });
  context.mock.method(globalThis, "fetch", async () => new Response(archive()));
  await fetchRepositoryArchive(repository, selected);
  assert.deepEqual(timers.map(({ delay }) => delay), [180000, 30000]);
  assert.ok(timers.every(({ cleared }) => cleared));
});
