"use client";

import { ReactFlowProvider, useReactFlow } from "@xyflow/react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  MarkerType,
  ReactFlow,
  useEdgesState,
  useNodesState,
  useNodesInitialized,
  type Viewport,
} from "@xyflow/react";
import {
  fileGraphNodeTypes,
  type FileFlowNode,
  type FileGraphPort,
} from "@/components/molecules/FileGraphNode/FileGraphNode";
import {
  repositoryGraphEdgeTypes,
  type RepositoryFlowEdge,
} from "@/components/molecules/RepositoryGraphEdge/RepositoryGraphEdge";
import { buildGraph } from "@/components/organisms/RepositoryGraph/visualization/buildGraph";
import {
  GRAPH_HORIZONTAL_GAP,
  GRAPH_NODE_HEIGHT,
  GRAPH_NODE_WIDTH,
  GRAPH_ORIGIN,
  GRAPH_VERTICAL_GAP,
  layoutGraph,
} from "@/components/organisms/RepositoryGraph/visualization/layoutGraph";
import {
  getActiveGraphIds,
  getGraphViewport,
  prepareGraphEdges,
  routeGraphEdges,
} from "@/components/organisms/RepositoryGraph/visualization/prepareGraphView";
import type { ModuleAnalysisResult } from "@/types/moduleRelationships";
import type { RepositoryFileClassification } from "@/types/repository";
import { soundManager } from "@/lib/audio/soundManager";

interface RepositoryGraphProps {
  fileClassification: RepositoryFileClassification;
  moduleRelationships: ModuleAnalysisResult | null;
  onReady?: () => void;
}

const EMPTY_MODULE_ANALYSIS: ModuleAnalysisResult = {
  imports: [],
  exports: [],
  relationships: [],
};

/** Wait for measured nodes and a paint opportunity before completing loading. */
function RepositoryGraphReady({
  revision,
  empty,
  onReady,
}: {
  revision: number;
  empty: boolean;
  onReady?: () => void;
}) {
  const initialized = useNodesInitialized();
  const reportedRevision = useRef(0);
  useEffect(() => {
    if (
      !onReady ||
      revision === 0 ||
      reportedRevision.current === revision ||
      (!empty && !initialized)
    )
      return;
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        reportedRevision.current = revision;
        onReady();
      });
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
    };
  }, [revision, empty, initialized, onReady]);
  return null;
}

export function RepositoryGraph(props: RepositoryGraphProps) {
  return (
    <ReactFlowProvider>
      <RepositoryGraphContent {...props} />
    </ReactFlowProvider>
  );
}

function RepositoryGraphContent({
  fileClassification,
  moduleRelationships,
  onReady,
}: RepositoryGraphProps) {
  const graph = useMemo(
    () =>
      buildGraph(
        fileClassification,
        moduleRelationships ?? EMPTY_MODULE_ANALYSIS,
      ),
    [fileClassification, moduleRelationships],
  );
  const container = useRef<HTMLDivElement>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState<FileFlowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<RepositoryFlowEdge>(
    [],
  );
  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 1 });
  const [layoutRevision, setLayoutRevision] = useState(0);

  useEffect(() => {
    let active = true;
    void layoutGraph(graph).then((positioned) => {
      if (!active) return;
      const ordered = [...positioned.nodes].sort(
        (left, right) =>
          left.position.x - right.position.x ||
          left.position.y - right.position.y ||
          left.path.localeCompare(right.path),
      );
      const numbers = new Map(
        ordered.map((node, index) => [node.id, index + 1]),
      );
      setNodes(
        positioned.nodes.map((node) => ({
          id: node.id,
          type: node.type,
          data: {
            label: node.label,
            category: node.category,
            path: node.path,
            index: numbers.get(node.id)!,
          },
          position: node.position,
          width: GRAPH_NODE_WIDTH,
          height: GRAPH_NODE_HEIGHT,
          ariaLabel: `${numbers.get(node.id)}. ${node.label}, ${node.category}`,
        })),
      );
      setEdges(
        prepareGraphEdges(positioned.edges).map(
          ({ id, source, target, label }) => ({
            id,
            source,
            target,
            type: "relationship",
            data: { label },
          }),
        ),
      );
      setLayoutRevision((revision) => revision + 1);
    });
    return () => {
      active = false;
    };
  }, [graph, setNodes, setEdges]);

  const selectedIds = useMemo(
    () => new Set(nodes.filter((node) => node.selected).map((node) => node.id)),
    [nodes],
  );
  const selectedEdgeIds = useMemo(
    () => new Set(edges.filter((edge) => edge.selected).map((edge) => edge.id)),
    [edges],
  );
  const active = useMemo(
    () => getActiveGraphIds(selectedIds, edges, selectedEdgeIds),
    [selectedIds, edges, selectedEdgeIds],
  );
  const routes = useMemo(
    () =>
      routeGraphEdges(
        nodes,
        edges.map((edge) => ({
          id: edge.id,
          source: edge.source,
          target: edge.target,
          label: edge.data?.label,
        })),
        {
          nodeWidth: GRAPH_NODE_WIDTH,
          nodeHeight: GRAPH_NODE_HEIGHT,
          horizontalGap: GRAPH_HORIZONTAL_GAP,
          verticalGap: GRAPH_VERTICAL_GAP,
        },
      ),
    [nodes, edges],
  );
  const right = routes.reduce(
    (maximum, route) => Math.max(maximum, route.bounds.right),
    nodes.reduce(
      (maximum, node) => Math.max(maximum, node.position.x + GRAPH_NODE_WIDTH),
      GRAPH_ORIGIN,
    ),
  );
  const bottom = routes.reduce(
    (maximum, route) => Math.max(maximum, route.bounds.bottom),
    nodes.reduce(
      (maximum, node) => Math.max(maximum, node.position.y + GRAPH_NODE_HEIGHT),
      GRAPH_ORIGIN,
    ),
  );
  const bounds = useMemo(() => ({ right, bottom }), [right, bottom]);
  const latestBounds = useRef(bounds);
  const { setCenter } = useReactFlow();

  function handleNodeClick(_: React.MouseEvent, node: FileFlowNode) {
    soundManager.play("nodes", { cooldownMs: 0 });
    const width = node.measured?.width ?? GRAPH_NODE_WIDTH;
    const height = node.measured?.height ?? GRAPH_NODE_HEIGHT;

    void setCenter(node.position.x + width / 2, node.position.y + height / 2, {
      zoom: 1.4,
      duration: 600,
      interpolate: "smooth",
    });
  }
  useEffect(() => {
    latestBounds.current = bounds;
  }, [bounds]);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setViewport(
        getGraphViewport(
          latestBounds.current,
          entry.contentRect.width,
          entry.contentRect.height,
          GRAPH_ORIGIN,
        ),
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [layoutRevision]);

  const routesById = useMemo(
    () => new Map(routes.map((route) => [route.id, route])),
    [routes],
  );
  const portsByNode = useMemo(() => {
    const ports = new Map<
      string,
      { sourcePorts: FileGraphPort[]; targetPorts: FileGraphPort[] }
    >();
    const edgeById = new Map(edges.map((edge) => [edge.id, edge]));
    for (const route of routes) {
      const edge = edgeById.get(route.id)!;
      const source = ports.get(edge.source) ?? {
        sourcePorts: [],
        targetPorts: [],
      };
      source.sourcePorts.push({
        id: route.sourceHandle,
        offset: route.sourceOffset,
      });
      ports.set(edge.source, source);
      const target = ports.get(edge.target) ?? {
        sourcePorts: [],
        targetPorts: [],
      };
      target.targetPorts.push({
        id: route.targetHandle,
        offset: route.targetOffset,
      });
      ports.set(edge.target, target);
    }
    return ports;
  }, [routes, edges]);
  const visibleNodes = useMemo(
    () =>
      nodes.map((node) => ({
        ...node,
        zIndex: node.selected ? 30 : active.nodeIds.has(node.id) ? 20 : 0,
        data: {
          ...node.data,
          active: active.nodeIds.has(node.id),
          ...portsByNode.get(node.id),
        },
      })),
    [nodes, active, portsByNode],
  );
  const visibleEdges = useMemo(
    () =>
      edges.map((edge) => {
        const highlighted = active.edgeIds.has(edge.id);
        const route = routesById.get(edge.id);
        return {
          ...edge,
          zIndex: highlighted ? 10 : 0,
          sourceHandle: route?.sourceHandle,
          targetHandle: route?.targetHandle,
          data: { label: edge.data!.label, active: highlighted, route },
          markerEnd: {
            type: MarkerType.Arrow,
            width: 10,
            height: 10,
            color: highlighted
              ? "var(--color-stroke-accent)"
              : "var(--color-stroke-default)",
          },
        };
      }),
    [edges, active, routesById],
  );

  return (
    <div
      ref={container}
      className="h-full min-h-0 w-full border border-stroke-subtle bg-background-base"
      aria-label="Repository file graph"
    >
      <ReactFlow
        nodes={visibleNodes}
        edges={visibleEdges}
        nodeTypes={fileGraphNodeTypes}
        edgeTypes={repositoryGraphEdgeTypes}
        zIndexMode="manual"
        onNodeClick={handleNodeClick}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onPaneClick={() => {
          setNodes((current) =>
            current.map((node) => ({ ...node, selected: false })),
          );
          setEdges((current) =>
            current.map((edge) => ({ ...edge, selected: false })),
          );
        }}
        viewport={viewport}
        onViewportChange={setViewport}
        nodesDraggable={false}
        nodesConnectable={false}
        panOnDrag
        zoomOnScroll
        zoomOnPinch
        minZoom={0.001}
        style={{ backgroundColor: "var(--color-background-primary)" }}
      >
        <RepositoryGraphReady
          revision={layoutRevision}
          empty={nodes.length === 0}
          onReady={onReady}
        />
      </ReactFlow>
    </div>
  );
}
