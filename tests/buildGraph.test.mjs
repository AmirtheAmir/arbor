import assert from "node:assert/strict";
import test from "node:test";
import { buildGraph } from "../src/components/organisms/RepositoryGraph/visualization/buildGraph.ts";

test("builds category-only file nodes and directed import and re-export edges", () => {
  const classification = {
    files: [
      { path: "src/app/page.tsx", name: "page.tsx", type: "file", sha: "a", category: "Routing", format: ".tsx" },
      { path: "src/components/Card.tsx", name: "Card.tsx", type: "file", sha: "b", category: "UI", format: ".tsx" },
      { path: "src/index.ts", name: "index.ts", type: "file", sha: "c", category: "Other", format: ".ts" },
    ],
    counts: {},
  };
  const modules = {
    imports: [],
    exports: [],
    relationships: [
      { from: "src/app/page.tsx", to: "src/components/Card.tsx", kind: "import", moduleSpecifier: "@/components/Card" },
      { from: "src/index.ts", to: "src/components/Card.tsx", kind: "re-export", moduleSpecifier: "./components/Card" },
    ],
  };

  assert.deepEqual(buildGraph(classification, modules), {
    nodes: [
      { id: "file:src/app/page.tsx", path: "src/app/page.tsx", label: "page.tsx", type: "file", category: "Routing" },
      { id: "file:src/components/Card.tsx", path: "src/components/Card.tsx", label: "Card.tsx", type: "file", category: "UI" },
      { id: "file:src/index.ts", path: "src/index.ts", label: "index.ts", type: "file", category: "Other" },
    ],
    edges: [
      { id: "relationship:0", source: "file:src/app/page.tsx", target: "file:src/components/Card.tsx", type: "import", moduleSpecifier: "@/components/Card" },
      { id: "relationship:1", source: "file:src/index.ts", target: "file:src/components/Card.tsx", type: "re-export", moduleSpecifier: "./components/Card" },
    ],
  });
});

test("keeps repeated relationship IDs unique and skips links outside the file set", () => {
  const classification = {
    files: [
      { path: "src/a.ts", name: "a.ts", type: "file", sha: "a", category: "Application Logic", format: ".ts" },
      { path: "src/b.ts", name: "b.ts", type: "file", sha: "b", category: "API & Integration", format: ".ts" },
    ],
    counts: {},
  };
  const relationship = { from: "src/a.ts", to: "src/b.ts", kind: "import", moduleSpecifier: "./b" };
  const graph = buildGraph(classification, {
    imports: [], exports: [], relationships: [relationship, relationship, { ...relationship, to: "missing.ts" }],
  });

  assert.deepEqual(graph.edges.map((edge) => edge.id), ["relationship:0", "relationship:1"]);
  assert.deepEqual(graph.nodes.map((node) => node.type), ["file", "file"]);
});


test("keeps every unique file visible without adding connections for local exports", () => {
  const files = [
    { path: "src/app/page.tsx", name: "page.tsx", type: "file", sha: "a", category: "Routing", format: ".tsx" },
    { path: "src/ui/Card.tsx", name: "Card.tsx", type: "file", sha: "b", category: "UI", format: ".tsx" },
    { path: "public/logo.svg", name: "logo.svg", type: "file", sha: "c", category: "Assets", format: ".svg" },
  ];
  const graph = buildGraph({ files: [...files, files[0]], counts: {} }, {
    imports: [],
    exports: [{ filePath: files[1].path, kind: "default", name: "default" }],
    relationships: [],
  });
  assert.deepEqual(graph.nodes.map(({ path }) => path), files.map(({ path }) => path));
  assert.deepEqual(graph.edges, []);
  assert.ok(graph.nodes.every((node) => Object.keys(node).sort().join() === "category,id,label,path,type"));
});
