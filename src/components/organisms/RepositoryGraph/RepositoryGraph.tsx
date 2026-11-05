"use client";

import { useEffect, useMemo, useState } from "react";
import { ReactFlow, useEdgesState, useNodesState, type Edge } from "@xyflow/react";
import { fileGraphNodeTypes, type FileFlowNode } from "@/components/molecules/FileGraphNode/FileGraphNode";
import { buildGraph } from "@/components/organisms/RepositoryGraph/visualization/buildGraph";
import { layoutGraph } from "@/components/organisms/RepositoryGraph/visualization/layoutGraph";
import type { ModuleAnalysisResult } from "@/types/moduleRelationships";
import type { RepositoryFileClassification } from "@/types/repository";

interface RepositoryGraphProps {
  fileClassification: RepositoryFileClassification;
  moduleRelationships: ModuleAnalysisResult | null;
}

const EMPTY_MODULE_ANALYSIS: ModuleAnalysisResult = {
  imports: [],
  exports: [],
  relationships: [],
};

export function RepositoryGraph({ fileClassification, moduleRelationships }: RepositoryGraphProps) {
  const graph = useMemo(
    () => buildGraph(fileClassification, moduleRelationships ?? EMPTY_MODULE_ANALYSIS),
    [fileClassification, moduleRelationships],
  );
  const [nodes, setNodes, onNodesChange] = useNodesState<FileFlowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [layoutVersion, setLayoutVersion] = useState(0);

  useEffect(() => {
    let active = true;
    void layoutGraph(graph).then((positioned) => {
      if (!active) return;
      setNodes(positioned.nodes.map((node) => ({
        id: node.id,
        type: node.type,
        data: { label: node.label, category: node.category, role: node.role,
          routeConventions: node.routeConventions, path: node.path },
        position: node.position,
      })));
      setEdges(positioned.edges.map(({ id, source, target }) => ({ id, source, target })));
      setLayoutVersion((version) => version + 1);
    });
    return () => { active = false; };
  }, [graph, setNodes, setEdges]);

  return (
    <div className="h-full min-h-0 w-full border border-stroke-subtle bg-background-base" aria-label="Repository file graph">
      <ReactFlow
        key={layoutVersion}
        nodes={nodes}
        edges={edges}
        nodeTypes={fileGraphNodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodesDraggable
        nodesConnectable={false}
        panOnDrag
        zoomOnScroll
        zoomOnPinch
        minZoom={0.02}
        fitView
        fitViewOptions={{ padding: 0.12 }}
        style={{ backgroundColor: "var(--color-background-primary)" }}
        defaultEdgeOptions={{ style: { stroke: "var(--color-text-primary)", strokeWidth: 1 } }}
      />
    </div>
  );
}
