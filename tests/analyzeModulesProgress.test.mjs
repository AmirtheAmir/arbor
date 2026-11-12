import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import { gzipSync } from "node:zlib";

const hook = registerHooks({ resolve(specifier, context, next) {
  return next(specifier.startsWith("@/")
    ? new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href : specifier, context);
} });
const { POST } = await import("../src/app/api/analyze-modules/route.ts");
hook.deregister();

process.env.VERCEL = "1";
let clientNumber = 0;
function request(stream = true, files = false) {
  return new Request("http://localhost/api/analyze-modules", { method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": `192.0.2.${++clientNumber}`, ...(stream ? { Accept: "application/x-ndjson" } : {}) },
    body: JSON.stringify({ repository: { owner: "example", name: "project", defaultBranch: "main" },
      tree: { sha: "root", items: files ? [{ path: "src/main.ts", name: "main.ts", type: "file", sha: "main" }] : [] },
    }),
  });
}

function archive() {
  const content = Buffer.from("export const ready = true;");
  const header = Buffer.alloc(512);
  header.write("project-main/src/main.ts");
  header.write(`${content.length.toString(8).padStart(11, "0")}\0`, 124, 12, "ascii");
  header.write("0", 156, 1, "ascii");
  return gzipSync(Buffer.concat([header, content, Buffer.alloc(512 - content.length), Buffer.alloc(1024)]));
}

async function events(response) {
  assert.match(response.headers.get("Content-Type"), /application\/x-ndjson/);
  return (await response.text()).trim().split("\n").map((line) => JSON.parse(line));
}

test("stream emits actual server checkpoints in order followed by the analysis result", async () => {
  const response = await POST(request());
  assert.equal(response.status, 200);
  const records = await events(response);
  assert.deepEqual(records.slice(0, 3), ["archive", "relationships", "details"].map((stage) => ({ type: "progress", stage })));
  assert.equal(records[3].type, "result");
  assert.deepEqual(records[3].result.imports, []);
});

test("stream begins before archive completion and releases concurrency slots after completion", async (context) => {
  let finishDownload;
  const gate = new Promise((resolve) => { finishDownload = resolve; });
  context.mock.method(globalThis, "fetch", async () => {
    await gate;
    return new Response(archive());
  });
  const first = await POST(request(true, true));
  const second = await POST(request(true, true));
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  const busy = await POST(request());
  assert.equal(busy.status, 429);
  finishDownload();
  const results = await Promise.all([events(first), events(second)]);
  assert.ok(results.every((records) => records.at(-1).result.exports.some((item) => item.name === "ready")));
  const retry = await POST(request(false));
  assert.equal(retry.status, 200);
  assert.deepEqual((await retry.json()).imports, []);
});

test("stream carries an error status while JSON callers retain the HTTP timeout status", async (context) => {
  context.mock.method(globalThis, "fetch", async () => {
    const error = new Error("Archive timed out"); error.name = "AbortError"; throw error;
  });
  const records = await events(await POST(request(true, true)));
  assert.deepEqual(records, [{ type: "error", status: 504, error: "Archive timed out" }]);
  const response = await POST(request(false, true));
  assert.equal(response.status, 504);
  assert.deepEqual(await response.json(), { error: "Archive timed out" });
});
