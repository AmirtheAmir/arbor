import assert from "node:assert/strict";
import test from "node:test";
import { classifyRepositoryFiles } from "../src/components/organisms/RepositoryGraph/analysis/classifyRepositoryFiles.ts";
import { buildGraph } from "../src/components/organisms/RepositoryGraph/visualization/buildGraph.ts";
import { buildContextualGraph, contextualGroupId } from "../src/components/organisms/RepositoryGraph/visualization/buildContextualGraph.ts";

const id = (path) => `file:${path}`;
const paths = ["src/app/page.tsx", "src/components/Navbar.tsx", "src/components/Footer.tsx", "src/app/globals.css",
  "src/assets/logo.svg", "src/components/Button.tsx", "src/components/button.css"];
const [page, navbar, footer, globals, logo, button, buttonCss] = paths;
function example(extra = []) {
  const tree = { sha: "tree", items: paths.map((path) => ({ path, name: path.split("/").at(-1), type: "file", sha: path })) };
  const relationships = [
    { from: page, to: navbar, kind: "import", moduleSpecifier: "../components/Navbar" },
    { from: page, to: footer, kind: "import", moduleSpecifier: "../components/Footer" },
    { from: page, to: globals, kind: "stylesheet-import", moduleSpecifier: "./globals.css" },
    { from: navbar, to: logo, kind: "asset-reference", moduleSpecifier: "../assets/logo.svg" },
    { from: navbar, to: button, kind: "import", moduleSpecifier: "./Button" },
    { from: button, to: buttonCss, kind: "stylesheet-import", moduleSpecifier: "./button.css" },
    ...extra,
  ];
  return buildGraph(classifyRepositoryFiles(tree), { imports: [], exports: [], relationships });
}

test("contextual categories repeat by source, count unique files, and partition members by role", () => {
  const graph = example();
  const result = buildContextualGraph(graph, { rootFileIds: [page] });
  assert.deepEqual(result.groups.map((group) => [group.contextPath, group.category, group.elementCount]).sort(), [
    [page, "UI", 3], [navbar, "UI", 1], [navbar, "Assets", 1], [button, "UI", 1],
  ].sort());
  const ui = result.groups.find((group) => group.contextPath === page);
  assert.deepEqual(ui.memberFileIds, [id(globals), id(footer), id(navbar)].sort());
  assert.deepEqual(ui.membersByRole, [
    { role: "Global stylesheet", memberFileIds: [id(globals)] },
    { role: "Navigation component", memberFileIds: [id(navbar)] },
    { role: "UI component", memberFileIds: [id(footer)] },
  ]);
  assert.equal(new Set(result.groups.map((group) => group.id)).size, 4);
  assert.deepEqual(result.visibleFileIds, [id(page)]);
  assert.deepEqual(result.visibleGroupIds, [ui.id]);
  assert.equal(result.connections.length, 2, "different relationship kinds retain their own aggregate");
  assert.ok(result.connections.every((connection) => connection.source === id(page) && connection.target === ui.id && connection.aggregated));
  assert.deepEqual(result.connections.flatMap((connection) => connection.relationshipIds).sort(), ui.relationshipIds.slice().sort());
  assert.deepEqual(result.relationships, graph.edges);
});

test("expanded groups reveal canonical files and original edges, then files reveal their own groups", () => {
  const graph = example();
  const pageUI = contextualGroupId(id(page), "outgoing", "UI");
  const navbarUI = contextualGroupId(id(navbar), "outgoing", "UI");
  const navbarAssets = contextualGroupId(id(navbar), "outgoing", "Assets");
  const buttonUI = contextualGroupId(id(button), "outgoing", "UI");
  const result = buildContextualGraph(graph, { rootFileIds: [page], expandedFileIds: [navbar, button],
    expandedGroupIds: [pageUI, navbarUI, navbarAssets, buttonUI] });
  assert.deepEqual(new Set(result.visibleFileIds), new Set(paths.map(id)));
  assert.equal(result.files.length, paths.length);
  assert.equal(new Set(result.files.map((file) => file.path)).size, paths.length);
  assert.deepEqual(new Set(result.visibleGroupIds), new Set([pageUI, navbarUI, navbarAssets, buttonUI]));
  assert.ok(result.connections.every((connection) => !connection.aggregated));
  assert.equal(result.connections.length, graph.edges.length);
  for (const connection of result.connections) {
    const original = result.relationships.find((edge) => edge.id === connection.relationshipIds[0]);
    assert.deepEqual([connection.source, connection.target, connection.type, connection.references[0]],
      [original.source, original.target, original.type, original.moduleSpecifier]);
  }
  assert.deepEqual(result.relationships, graph.edges, "expansion never rewrites the underlying relationships");
  const bounded = buildContextualGraph(graph, { rootFileIds: [page], expandedFileIds: paths,
    expandedGroupIds: [pageUI, navbarUI, navbarAssets, buttonUI], maxDepth: 0 });
  assert.deepEqual(bounded.exploredFileIds, [id(page)]);
});

test("incoming dependencies keep their original direction in collapsed and expanded projections", () => {
  const graph = example();
  const collapsed = buildContextualGraph(graph, { rootFileIds: [logo], directions: ["incoming"] });
  const group = collapsed.groups.find((item) => item.contextPath === logo);
  assert.equal(group.direction, "incoming");
  assert.deepEqual(group.memberFileIds, [id(navbar)]);
  assert.deepEqual([collapsed.connections[0].source, collapsed.connections[0].target], [group.id, id(logo)]);
  const expanded = buildContextualGraph(graph, { rootFileIds: [logo], directions: ["incoming"], expandedGroupIds: [group.id] });
  assert.deepEqual([expanded.connections[0].source, expanded.connections[0].target], [id(navbar), id(logo)]);
  assert.equal(expanded.connections[0].type, "asset-reference");
});

test("cycles and shared membership terminate without duplicating files or relationships", () => {
  const cycle = { from: button, to: navbar, kind: "import", moduleSpecifier: "./Navbar" };
  const duplicate = { from: page, to: navbar, kind: "import", moduleSpecifier: "../components/Navbar" };
  const distinct = { ...duplicate, kind: "re-export" };
  const graph = example([cycle, duplicate, distinct]);
  graph.nodes.push({ ...graph.nodes.find((node) => node.path === navbar), id: "duplicate-view" });
  graph.edges.push({ id: "missing", source: id(page), target: "missing-file", type: "import", moduleSpecifier: "missing" });
  const initial = buildContextualGraph(graph, { rootFileIds: [page], directions: ["outgoing", "incoming"] });
  const result = buildContextualGraph(graph, { rootFileIds: [page], directions: ["outgoing", "incoming"],
    expandedFileIds: paths, expandedGroupIds: initial.groups.map((group) => group.id) });
  assert.equal(result.files.length, paths.length);
  assert.equal(result.exploredFileIds.length, paths.length);
  assert.equal(result.relationships.length, 8);
  assert.equal(result.connections.length, 8);
  assert.equal(new Set(result.connections.map((connection) => connection.id)).size, 8);
  assert.ok(result.groups.filter((group) => group.memberFileIds.includes(id(navbar))).length > 1);
  assert.equal(result.groups.find((group) => group.contextPath === page && group.direction === "outgoing").elementCount, 3);
  const onlyCycle = { nodes: graph.nodes.filter((node) => [navbar, button].includes(node.path)),
    edges: graph.edges.filter((edge) => [id(navbar), id(button)].includes(edge.source) && [id(navbar), id(button)].includes(edge.target)) };
  assert.equal(buildContextualGraph(onlyCycle).rootFileIds.length, 1);
});

test("empty graphs and explicit unknown roots stay empty", () => {
  const empty = buildContextualGraph({ nodes: [], edges: [] });
  assert.deepEqual(empty.files, []); assert.deepEqual(empty.groups, []); assert.deepEqual(empty.connections, []);
  assert.deepEqual(buildContextualGraph(example(), { rootFileIds: ["unknown"] }).visibleFileIds, []);
});
