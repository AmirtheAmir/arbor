import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
const hook = registerHooks({ resolve(specifier, context, next) {
  return next(specifier.startsWith("@/")
    ? new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href : specifier, context);
} });
const { fetchRepositoryTree } = await import("../src/components/organisms/RepositoryInput/github/fetchRepositoryTree.ts");
hook.deregister();

const repository = {
  owner: "example",
  name: "project",
  defaultBranch: "release/next",
};

test("maps GitHub tree entries to files and directories", async (context) => {
  context.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(
      url,
      "https://api.github.com/repos/example/project/git/trees/release%2Fnext?recursive=1",
    );
    assert.equal(options.headers.Accept, "application/vnd.github+json");
    return Response.json({
      sha: "root-sha",
      truncated: false,
      tree: [
        { path: "src", type: "tree", sha: "directory-sha" },
        { path: "src/index.ts", type: "blob", sha: "file-sha" },
        { path: "vendor/library", type: "commit", sha: "submodule-sha" },
      ],
    });
  });

  assert.deepEqual(await fetchRepositoryTree(repository), {
    sha: "root-sha",
    items: [
      { name: "src", path: "src", type: "directory", sha: "directory-sha" },
      { name: "index.ts", path: "src/index.ts", type: "file", sha: "file-sha" },
      {
        name: "library",
        path: "vendor/library",
        type: "directory",
        sha: "submodule-sha",
        isSubmodule: true,
      },
    ],
  });
});

test("rejects a truncated tree instead of returning partial data", async (context) => {
  context.mock.method(globalThis, "fetch", async () =>
    Response.json({ sha: "root-sha", truncated: true, tree: [] }),
  );

  await assert.rejects(fetchRepositoryTree(repository), /truncated file tree/);
});

test("rejects an unsuccessful GitHub response", async (context) => {
  context.mock.method(globalThis, "fetch", async () => new Response(null, { status: 404 }));

  await assert.rejects(fetchRepositoryTree(repository), /tree request failed \(404\)/);
});

test("rejects a tree over 10,000 entries even when it contains only assets", async (context) => {
  context.mock.method(globalThis, "fetch", async () => Response.json({
    sha: "root", truncated: false,
    tree: Array.from({ length: 10001 }, (_, i) => ({ path: `assets/${i}.png`, type: "blob", sha: "asset" })),
  }));
  await assert.rejects(fetchRepositoryTree(repository), /10,000 tree-entry limit/);
});
