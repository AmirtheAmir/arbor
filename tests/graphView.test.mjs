import assert from "node:assert/strict";
import test from "node:test";
import { getActiveGraphIds, getGraphEdgePath, getGraphViewport, prepareGraphEdges } from "../src/components/organisms/RepositoryGraph/visualization/prepareGraphView.ts";

const edge = (id, source, target, type = "import") => ({ id, source, target, type, moduleSpecifier: `./${target}` });

test("one rendered connection retains every relationship and stacks distinct labels", () => {
  const edges = [edge("one", "a", "b"), edge("two", "a", "b", "re-export"),
    edge("three", "a", "b", "stylesheet-import"), edge("four", "a", "b", "asset-reference"),
    edge("reverse", "b", "a")];
  const original = structuredClone(edges);
  assert.deepEqual(prepareGraphEdges(edges), [
    { id: "one", source: "a", target: "b", label: "import\nexport\nasset", relationshipIds: ["one", "two", "three", "four"] },
    { id: "reverse", source: "b", target: "a", label: "import", relationshipIds: ["reverse"] },
  ]);
  assert.deepEqual(edges, original);
});

test("selection activates direct incoming and outgoing files without following neighbors", () => {
  const edges = [edge("in", "a", "b"), edge("out", "b", "c"), edge("next", "c", "d"), edge("else", "x", "y")];
  const active = getActiveGraphIds(new Set(["b"]), edges);
  assert.deepEqual([...active.nodeIds].sort(), ["a", "b", "c"]);
  assert.deepEqual([...active.edgeIds].sort(), ["in", "out"]);
  const isolated = getActiveGraphIds(new Set(["alone"]), edges);
  assert.deepEqual([...isolated.nodeIds], ["alone"]);
  assert.equal(isolated.edgeIds.size, 0);
  const cleared = getActiveGraphIds(new Set(), edges);
  assert.equal(cleared.nodeIds.size, 0);
  assert.equal(cleared.edgeIds.size, 0);
});

test("selecting an edge activates its endpoints and clearing selection resets them", () => {
  const edges = [edge("chosen", "a", "b"), edge("next", "b", "c")];
  const selected = getActiveGraphIds(new Set(), edges, new Set(["chosen"]));
  assert.deepEqual([...selected.nodeIds].sort(), ["a", "b"]);
  assert.deepEqual([...selected.edgeIds], ["chosen"]);
  const cleared = getActiveGraphIds(new Set(), edges, new Set());
  assert.equal(cleared.nodeIds.size, 0);
  assert.equal(cleared.edgeIds.size, 0);
});

test("small graphs retain the 56px origin and oversized graphs fit from that origin", () => {
  assert.deepEqual(getGraphViewport({ right: 604, bottom: 196 }, 800, 600), { x: 0, y: 0, zoom: 1 });
  const bounds = { right: 1270, bottom: 666 };
  const viewport = getGraphViewport(bounds, 600, 400);
  assert.ok(viewport.zoom < 1);
  assert.equal(56 * viewport.zoom + viewport.x, 56);
  assert.equal(56 * viewport.zoom + viewport.y, 56);
  assert.ok(bounds.right * viewport.zoom + viewport.x <= 600 - 56);
  assert.ok(bounds.bottom * viewport.zoom + viewport.y <= 400 - 56);
});

test("tiny canvases reduce margins so the first file remains inside the viewport", () => {
  const bounds = { right: 266, bottom: 102 };
  const viewport = getGraphViewport(bounds, 64, 80);
  const left = 56 * viewport.zoom + viewport.x;
  const top = 56 * viewport.zoom + viewport.y;
  assert.ok(left >= 0 && top >= 0);
  assert.ok(left < 64 && top < 80);
  assert.ok(bounds.right * viewport.zoom + viewport.x <= 64);
  assert.ok(bounds.bottom * viewport.zoom + viewport.y <= 80);
});

function segments(path) {
  const tokens = path.match(/[MHV]|-?\d+(?:\.\d+)?/g);
  const result = [];
  let x = 0;
  let y = 0;
  for (let index = 0; index < tokens.length;) {
    const command = tokens[index++];
    if (command === "M") { x = Number(tokens[index++]); y = Number(tokens[index++]); continue; }
    const nextX = command === "H" ? Number(tokens[index++]) : x;
    const nextY = command === "V" ? Number(tokens[index++]) : y;
    result.push({ x1: x, y1: y, x2: nextX, y2: nextY });
    x = nextX; y = nextY;
  }
  return result;
}

function crosses(segment, rectangle) {
  if (segment.y1 === segment.y2) return segment.y1 > rectangle.y && segment.y1 < rectangle.y + 46 &&
    Math.max(segment.x1, segment.x2) > rectangle.x && Math.min(segment.x1, segment.x2) < rectangle.x + 210;
  return segment.x1 > rectangle.x && segment.x1 < rectangle.x + 210 &&
    Math.max(segment.y1, segment.y2) > rectangle.y && Math.min(segment.y1, segment.y2) < rectangle.y + 46;
}

test("a skipped-column edge detours around the middle file using square segments", () => {
  const route = getGraphEdgePath({ sourceX: 266, sourceY: 79, targetX: 732, targetY: 79 });
  assert.doesNotMatch(route.path, /[CQSA]/);
  assert.ok(segments(route.path).every((segment) => !crosses(segment, { x: 394, y: 56 })));
  assert.equal(route.labelY, 79);
  assert.ok(route.labelX > 604 && route.labelX < 732);
  assert.ok(route.path.endsWith("H 732"));
});

test("adjacent branches enter from the left and cycle routes stay outside file cards", () => {
  const branch = getGraphEdgePath({ sourceX: 266, sourceY: 79, targetX: 394, targetY: 173 });
  assert.equal(branch.labelY, 173);
  assert.ok(branch.path.endsWith("H 394"));
  const cycle = getGraphEdgePath({ sourceX: 604, sourceY: 79, targetX: 56, targetY: 79 });
  assert.ok(segments(cycle.path).every((segment) =>
    !crosses(segment, { x: 56, y: 56 }) && !crosses(segment, { x: 394, y: 56 })));
  assert.ok(cycle.path.endsWith("H 56"));
});
