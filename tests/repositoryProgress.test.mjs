import assert from "node:assert/strict";
import test from "node:test";
import { REPOSITORY_PROGRESS, readRepositoryAnalysis } from "../src/components/organisms/RepositoryInput/github/repositoryProgress.ts";

const analysis = {
  imports: [], exports: [{ filePath: "src/café.ts", kind: "named", name: "café" }], relationships: [],
  fileClassification: { files: [], counts: {} }, entryPoints: [], externalServices: [],
};

function stream(records, splitBytes = 1) {
  const bytes = new TextEncoder().encode(records);
  return new Response(new ReadableStream({ start(controller) {
    for (let start = 0; start < bytes.length; start += splitBytes) controller.enqueue(bytes.slice(start, start + splitBytes));
    controller.close();
  } }), { headers: { "Content-Type": "application/x-ndjson; charset=utf-8" } });
}

test("seven checkpoints reserve 100 percent for graph completion", () => {
  assert.deepEqual(Object.values(REPOSITORY_PROGRESS), [5, 15, 20, 65, 85, 95, 100]);
  assert.equal(REPOSITORY_PROGRESS.graph, 100);
});

test("decodes progress and UTF-8 result records across arbitrary network fragments", async () => {
  const progress = [];
  const records = [
    { type: "progress", stage: "archive" },
    { type: "progress", stage: "relationships" },
    { type: "progress", stage: "details" },
    { type: "result", result: analysis },
  ];
  const response = stream(records.map((record) => JSON.stringify(record)).join("\n"));
  assert.deepEqual(await readRepositoryAnalysis(response, (stage) => progress.push(stage)), analysis);
  assert.deepEqual(progress, ["archive", "relationships", "details"]);
  assert.equal(response.body.locked, false);
});

test("handles multiple records per chunk and regular JSON responses", async () => {
  const records = `${JSON.stringify({ type: "progress", stage: "archive" })}\n\n${JSON.stringify({ type: "result", result: analysis })}\n`;
  assert.deepEqual(await readRepositoryAnalysis(stream(records, 10000)), analysis);
  assert.deepEqual(await readRepositoryAnalysis(Response.json(analysis)), analysis);
});

test("surfaces streamed failures instead of treating them as successful analysis", async () => {
  const response = stream(`${JSON.stringify({ type: "progress", stage: "archive" })}\n${JSON.stringify({ type: "error", status: 504, error: "Archive timed out" })}\n`);
  await assert.rejects(readRepositoryAnalysis(response), /Archive timed out/);
  assert.equal(response.body.locked, false);
});

test("rejects incomplete, malformed, and invalid progress streams", async () => {
  await assert.rejects(readRepositoryAnalysis(stream('{"type":"progress","stage":"archive"}\n')), /without a result/);
  await assert.rejects(readRepositoryAnalysis(stream('{"type":"result"')), SyntaxError);
  await assert.rejects(readRepositoryAnalysis(stream('{"type":"progress","stage":"graph"}\n')), /Invalid repository analysis event/);
  await assert.rejects(readRepositoryAnalysis(new Response(null, { headers: { "Content-Type": "application/x-ndjson" } })), /stream is missing/);
  await assert.rejects(readRepositoryAnalysis(Response.json({ error: "Busy" }, { status: 429 })), /429/);
});
