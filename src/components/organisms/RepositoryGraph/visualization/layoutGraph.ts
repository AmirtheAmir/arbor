import ELK, { type ElkNode } from "elkjs/lib/elk.bundled.js";
import type { GraphNode, RepositoryGraph } from "@/components/organisms/RepositoryGraph/visualization/buildGraph";

export interface PositionedGraph extends RepositoryGraph {
  nodes: (GraphNode & { position: { x: number; y: number } })[];
}

const elk = new ELK();
export const GRAPH_NODE_WIDTH = 230;
export const GRAPH_NODE_HEIGHT = 46;
export const GRAPH_HORIZONTAL_GAP = 128;
export const GRAPH_VERTICAL_GAP = 48;
export const GRAPH_ORIGIN = 56;

function fallbackLayout(graph: RepositoryGraph): PositionedGraph {
  return {
    edges: graph.edges,
    nodes: graph.nodes.map((node, index) => ({ ...node,
      position: { x: GRAPH_ORIGIN, y: GRAPH_ORIGIN + index * (GRAPH_NODE_HEIGHT + GRAPH_VERTICAL_GAP) },
    })),
  };
}

/** Uses ELK's dependency order on an exact grid, retaining every file and edge. */
export async function layoutGraph(graph: RepositoryGraph): Promise<PositionedGraph> {
  if (graph.nodes.length === 0) return { nodes: [], edges: graph.edges };

  const elkGraph: ElkNode = {
    id: "repository",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "RIGHT",
      "elk.separateConnectedComponents": "false",
      "elk.spacing.nodeNode": String(GRAPH_VERTICAL_GAP),
      "elk.layered.spacing.nodeNodeBetweenLayers": String(GRAPH_HORIZONTAL_GAP),
    },
    children: graph.nodes.map((node) => ({
      id: node.id,
      width: GRAPH_NODE_WIDTH,
      height: GRAPH_NODE_HEIGHT,
    })),
    edges: graph.edges.map((edge) => ({
      id: edge.id,
      sources: [edge.source],
      targets: [edge.target],
    })),
  };

  try {
    const result = await elk.layout(elkGraph);
    const placed = new Map(result.children?.map((node) => [node.id, node]));
    const columns = new Map<number, ElkNode[]>();
    for (const node of graph.nodes) {
      const position = placed.get(node.id);
      if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y))
        throw new Error(`ELK did not position ${node.id}`);
      const column = columns.get(position.x!) ?? [];
      column.push(position);
      columns.set(position.x!, column);
    }

    // Align every column to the top-left instead of vertically centering parents.
    // Only positions change; cyclic references keep their original direction.
    const positions = new Map<string, { x: number; y: number }>();
    [...columns].sort(([left], [right]) => left - right).forEach(([, column], columnIndex) => {
      column.sort((left, right) => left.y! - right.y! || left.id.localeCompare(right.id));
      column.forEach((node, rowIndex) => positions.set(node.id, {
        x: GRAPH_ORIGIN + columnIndex * (GRAPH_NODE_WIDTH + GRAPH_HORIZONTAL_GAP),
        y: GRAPH_ORIGIN + rowIndex * (GRAPH_NODE_HEIGHT + GRAPH_VERTICAL_GAP),
      }));
    });
    const nodes = graph.nodes.map((node) => ({ ...node, position: positions.get(node.id)! }));
    return { nodes, edges: graph.edges };
  } catch {
    return fallbackLayout(graph);
  }
}
