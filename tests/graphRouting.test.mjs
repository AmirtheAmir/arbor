import assert from "node:assert/strict";
import test from "node:test";
import { routeGraphEdges } from "../src/components/organisms/RepositoryGraph/visualization/prepareGraphView.ts";

const node = (id, x, y) => ({ id, position: { x, y } });
const edge = (id, source, target) => ({ id, source, target });
const EPSILON = 0.0001;

function points(path) {
  assert.match(path, /^M /);
  assert.doesNotMatch(path, /[CLQAST]/i, "connections must consist of rigid horizontal and vertical lines");
  const tokens = path.match(/[MHV]|-?\d+(?:\.\d+)?/g);
  const result = [];
  let x = 0;
  let y = 0;
  for (let index = 0; index < tokens.length;) {
    const command = tokens[index++];
    if (command === "M") {
      x = Number(tokens[index++]);
      y = Number(tokens[index++]);
    } else if (command === "H") {
      x = Number(tokens[index++]);
    } else {
      assert.equal(command, "V");
      y = Number(tokens[index++]);
    }
    assert.ok(Number.isFinite(x) && Number.isFinite(y));
    result.push({ x, y });
  }
  return result;
}

function segments(route) {
  const vertices = points(route.path);
  return vertices.slice(1).map((end, index) => ({ start: vertices[index], end }))
    .filter(({ start, end }) => start.x !== end.x || start.y !== end.y);
}

function assertParallelClearance(routes, isAttachment = () => false) {
  for (let first = 0; first < routes.length; first += 1) {
    for (const second of routes.slice(first + 1)) {
      for (const a of segments(routes[first])) {
        for (const b of segments(second)) {
          if (isAttachment(routes[first], a) || isAttachment(second, b)) continue;
          const aVertical = a.start.x === a.end.x;
          const bVertical = b.start.x === b.end.x;
          if (aVertical !== bVertical) continue;
          const along = aVertical ? "y" : "x";
          const across = aVertical ? "x" : "y";
          const overlap = Math.min(Math.max(a.start[along], a.end[along]), Math.max(b.start[along], b.end[along])) -
            Math.max(Math.min(a.start[along], a.end[along]), Math.min(b.start[along], b.end[along]));
          if (overlap <= EPSILON) continue;
          const distance = Math.abs(a.start[across] - b.start[across]);
          assert.ok(distance >= 3 - EPSILON,
            `${routes[first].id} and ${second.id} ${aVertical ? "vertical" : "horizontal"} segments have only ${distance}px center spacing: ${JSON.stringify(a)} / ${JSON.stringify(b)}`);
        }
      }
    }
  }
}

function assertAvoidsCards(routes, nodes) {
  for (const route of routes) {
    for (const { start, end } of segments(route)) {
      for (const { id, position } of nodes) {
        const vertical = start.x === end.x;
        const across = vertical ? start.x : start.y;
        const minimumAcross = vertical ? position.x : position.y;
        const maximumAcross = minimumAcross + (vertical ? 210 : 46);
        if (across <= minimumAcross + EPSILON || across >= maximumAcross - EPSILON) continue;
        const minimumAlong = vertical ? position.y : position.x;
        const maximumAlong = minimumAlong + (vertical ? 46 : 210);
        const minimum = vertical ? Math.min(start.y, end.y) : Math.min(start.x, end.x);
        const maximum = vertical ? Math.max(start.y, end.y) : Math.max(start.x, end.x);
        assert.ok(Math.min(maximum, maximumAlong) - Math.max(minimum, minimumAlong) <= EPSILON,
          `${route.id} crosses ${id}: ${JSON.stringify({ start, end })}`);
      }
    }
  }
}

function assertEndpoints(routes, nodes, edges) {
  const byId = new Map(nodes.map((entry) => [entry.id, entry]));
  const byEdge = new Map(edges.map((entry) => [entry.id, entry]));
  for (const route of routes) {
    const connection = byEdge.get(route.id);
    const source = byId.get(connection.source);
    const target = byId.get(connection.target);
    const vertices = points(route.path);
    assert.deepEqual(vertices[0], { x: source.position.x + 210, y: source.position.y + route.sourceOffset });
    assert.deepEqual(vertices.at(-1), { x: target.position.x, y: target.position.y + route.targetOffset });
    assert.ok(route.sourceOffset > 0 && route.sourceOffset < 46);
    assert.ok(route.targetOffset > 0 && route.targetOffset < 46);
    assert.ok(route.sourceHandle && route.targetHandle);
  }
}

function attachmentFilter(nodes, edges) {
  const byRoute = new Map(edges.map((connection) => [connection.id, connection]));
  const byNode = new Map(nodes.map((entry) => [entry.id, entry]));
  return (route, segment) => {
    const connection = byRoute.get(route.id);
    const source = byNode.get(connection.source);
    const destination = byNode.get(connection.target);
    const insideSourceStub = Math.min(segment.start.x, segment.end.x) >= source.position.x + 210 - EPSILON &&
      Math.max(segment.start.x, segment.end.x) <= source.position.x + 214 + EPSILON;
    const insideTargetStub = Math.min(segment.start.x, segment.end.x) >= destination.position.x - 4 - EPSILON &&
      Math.max(segment.start.x, segment.end.x) <= destination.position.x + EPSILON;
    return insideSourceStub || insideTargetStub;
  };
}

test("fan-out connections keep separate ports and 2px-clear parallel segments", () => {
  const nodes = [node("a", 56, 56), node("b", 394, 56), node("c", 394, 150), node("d", 394, 244)];
  const edges = [edge("a-b", "a", "b"), edge("a-c", "a", "c"), edge("a-d", "a", "d")];
  const routes = routeGraphEdges(nodes, edges);
  assert.equal(routes.length, edges.length);
  assert.equal(new Set(routes.map((route) => route.sourceOffset)).size, edges.length);
  assertEndpoints(routes, nodes, edges);
  assertAvoidsCards(routes, nodes);
  assertParallelClearance(routes);
});

test("fan-in connections keep separate ports and 2px-clear parallel segments", () => {
  const nodes = [node("a", 56, 56), node("b", 56, 150), node("c", 56, 244), node("d", 394, 150)];
  const edges = [edge("a-d", "a", "d"), edge("b-d", "b", "d"), edge("c-d", "c", "d")];
  const routes = routeGraphEdges(nodes, edges);
  assert.equal(new Set(routes.map((route) => route.targetOffset)).size, edges.length);
  assertEndpoints(routes, nodes, edges);
  assertAvoidsCards(routes, nodes);
  assertParallelClearance(routes);
});

test("connections from different nodes separate both their trunks and terminal runs", () => {
  const nodes = [node("a", 56, 56), node("b", 56, 150), node("c", 394, 150), node("d", 394, 244)];
  const edges = [edge("a-c", "a", "c"), edge("b-d", "b", "d")];
  const routes = routeGraphEdges(nodes, edges);
  assertEndpoints(routes, nodes, edges);
  assertParallelClearance(routes);
});

test("long and reverse connections use separate gutters outside every card", () => {
  const nodes = [node("a", 56, 56), node("b", 394, 56), node("c", 732, 56),
    node("d", 56, 150), node("e", 394, 150), node("f", 732, 150)];
  const edges = [edge("a-c", "a", "c"), edge("d-f", "d", "f"), edge("c-a", "c", "a"), edge("f-d", "f", "d")];
  const routes = routeGraphEdges(nodes, edges);
  assertEndpoints(routes, nodes, edges);
  assertAvoidsCards(routes, nodes);
  assertParallelClearance(routes);
});

test("routing is deterministic when edge input order changes and does not mutate inputs", () => {
  const nodes = [node("a", 56, 56), node("b", 394, 56), node("c", 394, 150), node("d", 732, 56)];
  const edges = [edge("a-c", "a", "c"), edge("a-b", "a", "b"), edge("b-d", "b", "d"), edge("d-a", "d", "a")];
  const original = structuredClone({ nodes, edges });
  const ordered = (routes) => [...routes].sort((a, b) => a.id.localeCompare(b.id));
  assert.deepEqual(ordered(routeGraphEdges(nodes, edges)), ordered(routeGraphEdges(nodes, [...edges].reverse())));
  assert.deepEqual({ nodes, edges }, original);
});

test("dragged nodes get fresh routes ending on their new handles without crossing cards", () => {
  const nodes = [node("a", 56, 56), node("b", 394, 56), node("c", 732, 56)];
  const edges = [edge("a-b", "a", "b"), edge("a-c", "a", "c"), edge("b-c", "b", "c")];
  const before = routeGraphEdges(nodes, edges);
  const moved = nodes.map((entry) => entry.id === "b" ? node("b", 430, 180) : entry);
  const after = routeGraphEdges(moved, edges);
  assert.notDeepEqual(after.map(({ path }) => path), before.map(({ path }) => path));
  assertEndpoints(after, moved, edges);
  assertAvoidsCards(after, moved);
  assertParallelClearance(after);
});

test("dense fan-in and crossing detours keep full spacing until the final 4px card attachment", () => {
  const sources = Array.from({ length: 22 }, (_, index) => node(`source-${index}`, 56, 56 + index * 94));
  const target = node("target", 394, 56);
  const farTarget = node("far-target", 732, 71.5);
  const nodes = [...sources, target, farTarget];
  const edges = [...sources.map((source, index) => edge(`input-${index}`, source.id, target.id)),
    edge("early-detour", sources[1].id, farTarget.id)];
  const routes = routeGraphEdges(nodes, edges);
  assert.equal(routes.length, edges.length);
  assert.equal(new Set(routes.filter((route) => route.id.startsWith("input-")).map((route) => route.targetHandle)).size, 22);
  assertEndpoints(routes, nodes, edges);
  assertAvoidsCards(routes, nodes);

  // A 46px card cannot fit 22 ports at 3px pitch. Permit convergence only
  // within 4px of a card edge; every longer trunk must retain full spacing.
  const isAttachment = attachmentFilter(nodes, edges);
  for (const route of routes) {
    const longHorizontalRuns = segments(route).filter(({ start, end }) => start.y === end.y && Math.abs(start.x - end.x) > 4 + EPSILON);
    assert.ok(longHorizontalRuns.length > 0, `${route.id} must retain a separately routed main run`);
    assert.ok(longHorizontalRuns.every((segment) => !isAttachment(route, segment)));
  }
  assertParallelClearance(routes, isAttachment);
});

test("twelve return connections retain separate tracks in the narrow outer gutter", () => {
  const sources = Array.from({ length: 22 }, (_, index) => node(`source-${index}`, 56, 56 + index * 94));
  const returnSources = Array.from({ length: 12 }, (_, index) => node(`return-${index}`, 732, 56 + index * 94));
  const target = node("target", 394, 56);
  const nodes = [...sources, target, ...returnSources];
  const edges = [...sources.map((source, index) => edge(`input-${index}`, source.id, target.id)),
    ...returnSources.map((source, index) => edge(`back-${index}`, source.id, sources[0].id))];
  const routes = routeGraphEdges(nodes, edges);
  assert.equal(routes.length, edges.length);
  assertEndpoints(routes, nodes, edges);
  assertAvoidsCards(routes, nodes);
  assertParallelClearance(routes, attachmentFilter(nodes, edges));
});
