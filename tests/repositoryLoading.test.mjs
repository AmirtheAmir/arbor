import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";

const hook = registerHooks({ resolve(specifier, context, next) {
  return next(specifier.startsWith("@/")
    ? new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href : specifier, context);
} });
const { loadRepository } = await import("../src/components/organisms/RepositoryInput/github/loadRepository.ts");
hook.deregister();

const result = { imports: [], exports: [], relationships: [], fileClassification: { files: [], counts: {} }, entryPoints: [], externalServices: [] };

function github(context, analysisResponse, packagePresent = false, extraTreeEntries = []) {
  const urls = [];
  context.mock.method(globalThis, "fetch", async (url, options) => {
    urls.push(url);
    if (url === "https://api.github.com/repos/example/project") return Response.json({
      owner: { login: "example" }, name: "project", default_branch: "main", visibility: "public",
    });
    if (url.includes("/git/trees/")) return Response.json({ sha: "root", truncated: false,
      tree: [...(packagePresent ? [{ path: "package.json", type: "blob", sha: "package" }] : []), ...extraTreeEntries],
    });
    if (url.includes("/git/blobs/")) return Response.json({ encoding: "base64",
      content: Buffer.from('{"dependencies":{"react":"19"}}').toString("base64"),
    });
    assert.equal(url, "/api/analyze-modules");
    assert.equal(options.headers.Accept, "application/x-ndjson");
    return typeof analysisResponse === "function" ? analysisResponse() : analysisResponse;
  });
  return urls;
}

test("loader reports completed client/server stages but never reports graph completion", async (context) => {
  const records = ["archive", "relationships", "details"].map((stage) => JSON.stringify({ type: "progress", stage }));
  records.push(JSON.stringify({ type: "result", result }));
  github(context, new Response(records.join("\n"), { headers: { "Content-Type": "application/x-ndjson" } }), true);
  const stages = [];
  const loaded = await loadRepository("example", "project", (stage) => stages.push(stage));
  assert.deepEqual(stages, ["repository", "tree", "techStack", "archive", "relationships", "details"]);
  assert.deepEqual(loaded.techStack.technologies, [
    { name: "React", category: "UI Libraries", packages: ["react"], dependencyType: "runtime", confidence: "direct" },
  ]);
  assert.deepEqual(loaded.moduleRelationships, { imports: [], exports: [], relationships: [] });
});

test("missing optional package data completes its stage without a blob request", async (context) => {
  const urls = github(context, Response.json(result));
  const stages = [];
  const loaded = await loadRepository("example", "project", (stage) => stages.push(stage));
  assert.deepEqual(stages, ["repository", "tree", "techStack", "details"]);
  assert.deepEqual(loaded.techStack.technologies, []);
  assert.equal(urls.filter((url) => url.includes("/git/blobs/")).length, 0);
});

test("technology detection reads only the root manifest with no extra GitHub requests", async (context) => {
  const urls = github(context, Response.json(result), true, [
    { path: "packages/app/package.json", type: "blob", sha: "nested-package" },
    { path: "prisma/schema.prisma", type: "blob", sha: "schema" },
    { path: "tsconfig.json", type: "blob", sha: "config" },
    { path: ".env", type: "blob", sha: "environment" },
    { path: "src/index.ts", type: "blob", sha: "source" },
  ]);
  const loaded = await loadRepository("example", "project");
  assert.deepEqual(loaded.techStack.technologies.map(({ name }) => name), ["React"]);
  assert.equal(loaded.techStack.dependencyCount, 1);
  assert.equal(urls.filter((url) => url.includes("/git/blobs/")).length, 1);
  assert.equal(urls.filter((url) => url.startsWith("https://api.github.com/")).length, 3);
});

test("a nested package.json does not supply a root technology stack", async (context) => {
  const urls = github(context, Response.json(result), false, [
    { path: "packages/app/package.json", type: "blob", sha: "nested-package" },
  ]);
  const loaded = await loadRepository("example", "project");
  assert.deepEqual(loaded.techStack, { technologies: [], dependencyCount: null });
  assert.equal(urls.filter((url) => url.includes("/git/blobs/")).length, 0);
});

for (const mode of ["http", "stream", "network"]) {
  test(`supplemental ${mode} failure preserves fallback data and leaves graph completion to the UI`, async (context) => {
    github(context, () => {
      if (mode === "network") throw new Error("Network unavailable");
      if (mode === "http") return Response.json({ error: "Archive timed out" }, { status: 504 });
      return new Response('{"type":"error","status":504,"error":"Archive timed out"}\n', {
        headers: { "Content-Type": "application/x-ndjson" },
      });
    });
    const stages = [];
    const loaded = await loadRepository("example", "project", (stage) => stages.push(stage));
    assert.equal(stages.at(-1), "details");
    assert.ok(!stages.includes("graph"));
    assert.equal(loaded.moduleRelationships, null);
    assert.deepEqual(loaded.entryPoints, []);
    assert.deepEqual(loaded.externalServices, []);
  });
}

test("required repository failure does not falsely advance checkpoints", async (context) => {
  context.mock.method(globalThis, "fetch", async () => new Response("", { status: 404 }));
  const stages = [];
  await assert.rejects(loadRepository("example", "project", (stage) => stages.push(stage)), /404/);
  assert.deepEqual(stages, []);
});

test("an already aborted load makes no requests", async (context) => {
  context.mock.method(globalThis, "fetch", () => assert.fail("Unexpected request"));
  const controller = new AbortController(); controller.abort();
  await assert.rejects(loadRepository("example", "project", undefined, controller.signal), (error) => error.name === "AbortError");
});

test("client cancellation reaches the analysis request and is not swallowed as fallback", async (context) => {
  const controller = new AbortController();
  context.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.includes("/git/trees/")) return Response.json({ sha: "root", truncated: false, tree: [] });
    if (url.startsWith("https://api.github.com/")) return Response.json({
      owner: { login: "example" }, name: "project", default_branch: "main", visibility: "public",
    });
    assert.equal(options.signal, controller.signal);
    controller.abort();
    throw controller.signal.reason;
  });
  await assert.rejects(loadRepository("example", "project", undefined, controller.signal), (error) => error.name === "AbortError");
});
