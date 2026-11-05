import assert from "node:assert/strict";
import test from "node:test";
import { layoutGraph } from "../src/components/organisms/RepositoryGraph/visualization/layoutGraph.ts";

const file = (id, label = `${id}.tsx`) => ({
  id,
  path: `src/${label}`,
  label,
  type: "file",
  category: "UI",
});

test("dependency columns start at 56px with exact horizontal gaps", async () => {
  const graph = {
    nodes: [file("a"), file("b"), file("c")],
    edges: [
      { id: "a-b", source: "a", target: "b", type: "import", moduleSpecifier: "./b" },
      { id: "b-c", source: "b", target: "c", type: "import", moduleSpecifier: "./c" },
    ],
  };

  const layout = await layoutGraph(graph);
  assert.deepEqual(layout.nodes.map((node) => node.position), [
    { x: 56, y: 56 }, { x: 414, y: 56 }, { x: 772, y: 56 },
  ]);
  assert.equal(layout.edges, graph.edges);
  assert.deepEqual(graph.nodes.map(({ position }) => position), [undefined, undefined, undefined]);
});

test("branches align to the top and have exact vertical gaps", async () => {
  const graph = {
    nodes: [file("page"), file("loading"), file("map")],
    edges: [
      { id: "page-loading", source: "page", target: "loading", type: "import", moduleSpecifier: "./loading" },
      { id: "page-map", source: "page", target: "map", type: "re-export", moduleSpecifier: "./map" },
    ],
  };
  const layout = await layoutGraph(graph);
  assert.deepEqual(layout.nodes[0].position, { x: 56, y: 56 });
  assert.deepEqual(layout.nodes.slice(1).map((node) => node.position).sort((a, b) => a.y - b.y), [
    { x: 414, y: 56 }, { x: 414, y: 150 },
  ]);
  assert.equal(layout.edges, graph.edges);
});

test("cycles and disconnected files remain visible without overlapping", async () => {
  const graph = {
    nodes: [file("a"), file("b"), file("isolated"), file("other")],
    edges: [
      { id: "a-b", source: "a", target: "b", type: "import", moduleSpecifier: "./b" },
      { id: "b-a", source: "b", target: "a", type: "import", moduleSpecifier: "./a" },
    ],
  };
  const layout = await layoutGraph(graph);
  assert.deepEqual(layout.nodes.map(({ id }) => id), graph.nodes.map(({ id }) => id));
  assert.equal(layout.edges, graph.edges);
  for (let i = 0; i < layout.nodes.length; i += 1) {
    const a = layout.nodes[i].position;
    assert.ok(a.x >= 56 && a.y >= 56);
    for (const node of layout.nodes.slice(i + 1)) {
      const b = node.position;
      assert.ok(Math.abs(a.x - b.x) >= 358 || Math.abs(a.y - b.y) >= 94);
    }
  }
});

test("empty graphs stay empty and layout failures retain every file on the grid", async () => {
  assert.deepEqual(await layoutGraph({ nodes: [], edges: [] }), { nodes: [], edges: [] });

  const graph = {
    nodes: [file("a"), file("b")],
    edges: [{ id: "bad", source: "a", target: "missing", type: "import", moduleSpecifier: "./missing" }],
  };
  const layout = await layoutGraph(graph);
  assert.deepEqual(layout.nodes.map((node) => node.position), [{ x: 56, y: 56 }, { x: 56, y: 150 }]);
  assert.equal(layout.edges, graph.edges);
});
