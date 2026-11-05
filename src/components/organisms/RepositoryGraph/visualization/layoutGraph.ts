import ELK, { type ElkNode } from "elkjs/lib/elk.bundled.js";
import type { GraphNode, RepositoryGraph } from "@/components/organisms/RepositoryGraph/visualization/buildGraph";

export interface PositionedGraph extends RepositoryGraph {
  nodes: (GraphNode & { position: { x: number; y: number } })[];
}

const elk = new ELK();
const NODE_WIDTH = 240;
const MIN_NODE_HEIGHT = 120;
const NODE_SPACING = 48;

// The file card wraps long names. Reserve enough height without changing its styling.
function nodeHeight(node: GraphNode): number {
  return Math.max(MIN_NODE_HEIGHT, 40 + Math.ceil(node.label.length / 12) * 20 +
    (node.role ? 18 : 0) + (node.routeConventions?.length ?? 0) * 18);
}

function fallbackLayout(graph: RepositoryGraph): PositionedGraph {
  let y = 0;
  return {
    edges: graph.edges,
    nodes: graph.nodes.map((node) => {
      const positioned = { ...node, position: { x: 0, y } };
      y += nodeHeight(node) + NODE_SPACING;
      return positioned;
    }),
  };
}

/** Positions the existing graph with ELK; keeps all files visible if layout fails. */
export async function layoutGraph(graph: RepositoryGraph): Promise<PositionedGraph> {
  if (graph.nodes.length === 0) return { nodes: [], edges: graph.edges };

  const elkGraph: ElkNode = {
    id: "repository",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "RIGHT",
      "elk.spacing.nodeNode": String(NODE_SPACING),
      "elk.layered.spacing.nodeNodeBetweenLayers": "96",
      "elk.spacing.componentComponent": "96",
    },
    children: graph.nodes.map((node) => ({
      id: node.id,
      width: NODE_WIDTH,
      height: nodeHeight(node),
    })),
    edges: graph.edges.map((edge) => ({
      id: edge.id,
      sources: [edge.source],
      targets: [edge.target],
    })),
  };

  try {
    const result = await elk.layout(elkGraph);
    const positions = new Map(result.children?.map((node) => [node.id, { x: node.x, y: node.y }]));
    const nodes = graph.nodes.map((node) => {
      const position = positions.get(node.id);
      if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y)) {
        throw new Error(`ELK did not position ${node.id}`);
      }
      return { ...node, position: { x: position.x!, y: position.y! } };
    });
    return { nodes, edges: graph.edges };
  } catch {
    return fallbackLayout(graph);
  }
}
