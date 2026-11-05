import type { GraphEdge } from "@/components/organisms/RepositoryGraph/visualization/buildGraph";

export interface GraphViewEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  relationshipIds: string[];
}

export interface GraphEdgeRoute {
  id: string;
  sourceHandle: string;
  targetHandle: string;
  sourceOffset: number;
  targetOffset: number;
  path: string;
  labelX: number;
  labelY: number;
  bounds: { left: number; top: number; right: number; bottom: number };
}

interface RoutingNode {
  id: string;
  position: { x: number; y: number };
}

interface RoutingOptions {
  nodeWidth?: number;
  nodeHeight?: number;
  horizontalGap?: number;
  verticalGap?: number;
}

const LINE_PITCH = 3; // A 1px stroke with 2px of clear space beside it.

/** Separate connection points and parallel trunks without changing the graph. */
export function routeGraphEdges(
  nodes: readonly RoutingNode[],
  edges: readonly Pick<GraphViewEdge, "id" | "source" | "target">[],
  { nodeWidth = 210, nodeHeight = 46, horizontalGap = 128, verticalGap = 48 }: RoutingOptions = {},
): GraphEdgeRoute[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const valid = edges.filter((edge) => byId.has(edge.source) && byId.has(edge.target));
  const sources = new Map<string, number>();
  const targets = new Map<string, number>();
  const sourceLanes = new Map<string, number>();
  const targetLanes = new Map<string, number>();
  type Endpoint = { edge: typeof valid[number]; direction: "source" | "target" };
  const portGroups = new Map<string, Endpoint[]>();
  for (const edge of valid) {
    for (const direction of ["source", "target"] as const) {
      const node = byId.get(edge[direction])!;
      const gapLeft = node.position.x + (direction === "source" ? nodeWidth : -horizontalGap);
      const key = JSON.stringify([gapLeft, node.position.y]);
      const group = portGroups.get(key) ?? [];
      group.push({ edge, direction });
      portGroups.set(key, group);
    }
  }
  // Incoming and outgoing stubs share a gutter: allocate their attachment rows
  // together so an incoming line cannot cover another node's outgoing line.
  for (const group of portGroups.values()) {
    const opposite = (item: Endpoint) => byId.get(item.edge[item.direction === "source" ? "target" : "source"])!;
    group.sort((a, b) => opposite(a).position.y - opposite(b).position.y ||
      opposite(a).position.x - opposite(b).position.x || a.edge.id.localeCompare(b.edge.id) || a.direction.localeCompare(b.direction));
    const edgeIds = [...new Set(group.map(({ edge }) => edge.id))];
    const pitch = Math.min(LINE_PITCH, (nodeHeight - 8) / Math.max(1, edgeIds.length - 1));
    const top = byId.get(group[0].edge[group[0].direction])!.position.y;
    const laneStart = Math.max(4 - top, (nodeHeight - (edgeIds.length - 1) * LINE_PITCH) / 2);
    group.forEach(({ edge, direction }) => {
      const index = edgeIds.indexOf(edge.id);
      (direction === "source" ? sources : targets).set(edge.id,
        nodeHeight / 2 + (index - (edgeIds.length - 1) / 2) * pitch);
      (direction === "source" ? sourceLanes : targetLanes).set(edge.id, laneStart + index * LINE_PITCH);
    });
  }
  const vertical: { coordinate: number; start: number; end: number }[] = [];
  const horizontal: typeof vertical = [];
  // Reserve terminal runs before routing detours, including endpoints whose
  // edges are processed later. Dense fan-in rows can extend into row gutters.
  for (const edge of valid) {
    const source = byId.get(edge.source)!;
    const target = byId.get(edge.target)!;
    const right = source.position.x + nodeWidth;
    horizontal.push({ coordinate: source.position.y + sourceLanes.get(edge.id)!, start: right, end: right + horizontalGap },
      { coordinate: target.position.y + targetLanes.get(edge.id)!, start: Math.max(4, target.position.x - horizontalGap), end: target.position.x });
  }
  const overlaps = (a: number, b: number, c: number, d: number) => Math.max(a, c) <= Math.min(b, d) + 2;
  const blocked = (axis: "x" | "y", coordinate: number, start: number, end: number) => nodes.some((node) => {
    const across = axis === "x" ? node.position.x : node.position.y;
    const along = axis === "x" ? node.position.y : node.position.x;
    const breadth = axis === "x" ? nodeWidth : nodeHeight;
    const length = axis === "x" ? nodeHeight : nodeWidth;
    return coordinate > across - 2 && coordinate < across + breadth + 2 &&
      Math.max(start, along) < Math.min(end, along + length);
  });
  const verticalLane = (left: number, right: number, y1: number, y2: number) => {
    const start = Math.min(y1, y2);
    const end = Math.max(y1, y2);
    const inset = Math.min((right - left) / 4, right - left < horizontalGap ? 4 : 16);
    const candidates: number[] = [];
    for (let x = left + inset; x <= right - inset; x += LINE_PITCH) candidates.push(x);
    const available = candidates.filter((x) => !blocked("x", x, start, end));
    const score = (x: number) => vertical.filter((lane) => Math.abs(lane.coordinate - x) < LINE_PITCH &&
      overlaps(start, end, lane.start, lane.end)).length;
    const coordinate = available.find((x) => score(x) === 0) ??
      available.sort((a, b) => score(a) - score(b))[0] ?? (left + right) / 2;
    vertical.push({ coordinate, start, end });
    return coordinate;
  };
  const bottom = Math.max(0, ...nodes.map((node) => node.position.y + nodeHeight));
  const horizontalLane = (left: number, right: number, preferred: number) => {
    const start = Math.min(left, right);
    const end = Math.max(left, right);
    const free = (y: number) => y >= 4 && !blocked("y", y, start, end) &&
      !horizontal.some((lane) => Math.abs(lane.coordinate - y) < LINE_PITCH && overlaps(start, end, lane.start, lane.end));
    // First use nearby row gutters; overflow can use the open area below the graph.
    let coordinate: number | undefined;
    for (let distance = 0; distance <= verticalGap * 2 && coordinate === undefined; distance += LINE_PITCH) {
      coordinate = [preferred - distance, preferred + distance].find(free);
    }
    if (coordinate === undefined) {
      coordinate = bottom + 12;
      while (!free(coordinate)) coordinate += LINE_PITCH;
    }
    horizontal.push({ coordinate, start, end });
    return coordinate;
  };
  const routes = new Map<string, GraphEdgeRoute>();
  for (const edge of [...valid].sort((a, b) => a.id.localeCompare(b.id))) {
    const source = byId.get(edge.source)!;
    const target = byId.get(edge.target)!;
    const sourceOffset = sources.get(edge.id)!;
    const targetOffset = targets.get(edge.id)!;
    const sourceX = source.position.x + nodeWidth;
    const sourceY = source.position.y + sourceOffset;
    const targetX = target.position.x;
    const targetY = target.position.y + targetOffset;
    const sourceLaneY = source.position.y + sourceLanes.get(edge.id)!;
    const targetLaneY = target.position.y + targetLanes.get(edge.id)!;
    const exitX = sourceX + (sourceY === sourceLaneY ? 0 : 4);
    const entryX = targetX - (targetY === targetLaneY ? 0 : 4);
    let points: { x: number; y: number }[];
    let labelX: number;
    let labelY: number;
    if (targetX > sourceX && targetX - sourceX <= horizontalGap + 1) {
      const x = verticalLane(sourceX, targetX, sourceLaneY, targetLaneY);
      points = [{ x: exitX, y: sourceLaneY }, { x, y: sourceLaneY }, { x, y: targetLaneY }, { x: entryX, y: targetLaneY }];
      labelX = (x + entryX) / 2;
      labelY = targetLaneY;
    } else {
      const row = horizontalLane(Math.min(sourceX, targetX - horizontalGap),
        Math.max(sourceX + horizontalGap, targetX), Math.min(source.position.y, target.position.y) - verticalGap / 2);
      const exit = verticalLane(sourceX, sourceX + horizontalGap, sourceLaneY, row);
      const entry = verticalLane(Math.max(4, targetX - horizontalGap), targetX, row, targetLaneY);
      points = [{ x: exitX, y: sourceLaneY }, { x: exit, y: sourceLaneY }, { x: exit, y: row },
        { x: entry, y: row }, { x: entry, y: targetLaneY }, { x: entryX, y: targetLaneY }];
      labelX = (entry + entryX) / 2;
      labelY = targetLaneY;
    }
    // Only a 4px attachment stub compresses when a fixed-height card has too
    // many ports. The longer runs retain the full clear spacing in the gutter.
    points = [{ x: sourceX, y: sourceY }, { x: exitX, y: sourceY }, ...points,
      { x: entryX, y: targetY }, { x: targetX, y: targetY }];
    const path = points.slice(1).reduce((text, point, index) => text +
      (point.x === points[index].x ? ` V ${point.y}` : ` H ${point.x}`), `M ${sourceX} ${sourceY}`);
    routes.set(edge.id, { id: edge.id, sourceHandle: `${edge.id}:source`, targetHandle: `${edge.id}:target`,
      sourceOffset, targetOffset, path, labelX, labelY,
      bounds: { left: Math.min(...points.map((point) => point.x)), top: Math.min(...points.map((point) => point.y)),
        right: Math.max(...points.map((point) => point.x)), bottom: Math.max(...points.map((point) => point.y)) } });
  }
  return valid.map((edge) => routes.get(edge.id)!);
}

/** Keep every relationship while drawing one legible connection per file pair. */
export function prepareGraphEdges(edges: readonly GraphEdge[]): GraphViewEdge[] {
  const pairs = new Map<string, GraphViewEdge>();
  for (const edge of edges) {
    const key = JSON.stringify([edge.source, edge.target]);
    const label = edge.type === "re-export" ? "export" : edge.type === "asset-reference" ? "asset" : "import";
    const existing = pairs.get(key);
    if (existing) {
      existing.relationshipIds.push(edge.id);
      const labels = existing.label.split("\n");
      if (!labels.includes(label)) existing.label += `\n${label}`;
    } else {
      pairs.set(key, { id: edge.id, source: edge.source, target: edge.target, label, relationshipIds: [edge.id] });
    }
  }
  return [...pairs.values()];
}

/** Highlight only the selected files and their immediate incoming/outgoing links. */
export function getActiveGraphIds(
  selectedIds: ReadonlySet<string>,
  edges: readonly Pick<GraphEdge, "id" | "source" | "target">[],
  selectedEdgeIds: ReadonlySet<string> = new Set(),
) {
  const nodeIds = new Set(selectedIds);
  const edgeIds = new Set<string>();
  for (const edge of edges) {
    if (selectedIds.has(edge.source) || selectedIds.has(edge.target) || selectedEdgeIds.has(edge.id)) {
      nodeIds.add(edge.source);
      nodeIds.add(edge.target);
      edgeIds.add(edge.id);
    }
  }
  return { nodeIds, edgeIds };
}

/** Preserve the normal margin, shrinking it only for a very small canvas. */
export function getGraphViewport(
  bounds: { right: number; bottom: number },
  width: number,
  height: number,
  origin = 56,
) {
  const paddingX = width >= origin * 2 ? origin : Math.max(0, width) / 4;
  const paddingY = height >= origin * 2 ? origin : Math.max(0, height) / 4;
  const zoom = Math.max(0.001, Math.min(1,
    Math.max(1, width - paddingX * 2) / Math.max(1, bounds.right - origin),
    Math.max(1, height - paddingY * 2) / Math.max(1, bounds.bottom - origin)));
  return { x: paddingX - origin * zoom, y: paddingY - origin * zoom, zoom };
}

/** Route long links through grid gaps instead of through intermediate file cards. */
export function getGraphEdgePath({ sourceX, sourceY, targetX, targetY, horizontalGap = 128 }: {
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  horizontalGap?: number;
}) {
  const forward = targetX > sourceX;
  const loopY = Math.min(sourceY, targetY) - 32;
  if (forward && targetX - sourceX > horizontalGap + 1) {
    return {
      path: `M ${sourceX} ${sourceY} H ${sourceX + 24} V ${loopY} H ${targetX - 72} V ${targetY} H ${targetX}`,
      labelX: targetX - 36,
      labelY: targetY,
    };
  }
  if (!forward) {
    return {
      path: `M ${sourceX} ${sourceY} H ${sourceX + 24} V ${loopY} H ${targetX - 24} V ${targetY} H ${targetX}`,
      labelX: (sourceX + targetX) / 2,
      labelY: loopY,
    };
  }
  const bendX = sourceX + Math.min(24, (targetX - sourceX) / 2);
  return {
    path: `M ${sourceX} ${sourceY} H ${bendX} V ${targetY} H ${targetX}`,
    labelX: (bendX + targetX) / 2,
    labelY: targetY,
  };
}
