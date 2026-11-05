import assert from "node:assert/strict";
import test from "node:test";
import { fetchRepositoryFile } from "../src/components/organisms/RepositoryInput/github/fetchRepositoryFile.ts";

const repository = { owner: "example", name: "project" };
const file = { path: "package.json", type: "file", sha: "package-sha" };

test("fetches and decodes a UTF-8 Git blob by its tree SHA", async (context) => {
  const contents = '{"name":"café"}';
  context.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(
      url,
      "https://api.github.com/repos/example/project/git/blobs/package-sha",
    );
    assert.equal(options.headers.Accept, "application/vnd.github+json");
    return Response.json({
      encoding: "base64",
      content: Buffer.from(contents, "utf8").toString("base64"),
    });
  });

  assert.equal(await fetchRepositoryFile(repository, file), contents);
});

test("rejects unsupported content instead of parsing it", async (context) => {
  context.mock.method(globalThis, "fetch", async () =>
    Response.json({ encoding: "none", content: "" }),
  );

  await assert.rejects(fetchRepositoryFile(repository, file), /unsupported content/);
});
