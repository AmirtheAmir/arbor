import assert from "node:assert/strict";
import test from "node:test";
import { layoutGraph } from "../src/components/organisms/RepositoryGraph/visualization/layoutGraph.ts";

const file = (id, label = `${id}.tsx`) => ({
  id,
  path: `src/${label}`,
  label,
  type: "component",
  category: "Components",
});

test("ELK layers connected files left to right without overlapping node boxes", async () => {
  const graph = {
    nodes: [file("a"), file("b"), file("c")],
    edges: [
      { id: "a-b", source: "a", target: "b", type: "import", moduleSpecifier: "./b" },
      { id: "b-c", source: "b", target: "c", type: "import", moduleSpecifier: "./c" },
    ],
  };

  const layout = await layoutGraph(graph);
  assert.ok(layout.nodes[0].position.x + 240 < layout.nodes[1].position.x);
  assert.ok(layout.nodes[1].position.x + 240 < layout.nodes[2].position.x);
  assert.equal(layout.edges, graph.edges);
  assert.deepEqual(graph.nodes.map(({ position }) => position), [undefined, undefined, undefined]);
});

test("empty graphs stay empty and ELK failures retain separated file nodes", async () => {
  assert.deepEqual(await layoutGraph({ nodes: [], edges: [] }), { nodes: [], edges: [] });

  const graph = {
    nodes: [file("a"), file("b")],
    edges: [{ id: "bad", source: "a", target: "missing", type: "import", moduleSpecifier: "./missing" }],
  };
  const layout = await layoutGraph(graph);
  assert.deepEqual(layout.nodes.map((node) => node.position), [{ x: 0, y: 0 }, { x: 0, y: 168 }]);
  assert.equal(layout.edges, graph.edges);
});
