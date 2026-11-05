"use client";

import { Handle, Position, type Node, type NodeProps, type NodeTypes } from "@xyflow/react";
import type { GraphNodeType } from "@/components/organisms/RepositoryGraph/visualization/buildGraph";
import type { FileCategory } from "@/types/repository";

export type FileFlowNode = Node<
  { label: string; category: FileCategory; role?: string; routeConventions?: string[]; path: string },
  GraphNodeType
>;

/** Renders any classified repository file with one incoming and one outgoing handle. */
export function FileGraphNode({ data, selected }: NodeProps<FileFlowNode>) {
  return (
    <div
      title={data.path}
      className={`min-w-44 max-w-60 border bg-background-base px-3 py-2 ${selected ? "border-stroke-accent" : "border-stroke-subtle"}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{ width: 8, height: 8, backgroundColor: "var(--color-text-primary)", border: "1px solid var(--color-background-primary)" }}
      />
      <div className="min-w-0 break-all font-h7 text-text-primary">{data.label}</div>
      <div className="mt-1 font-h8 uppercase text-text-inactive-primary">{data.category}</div>
      {data.role && <div className="font-h8 text-text-inactive-primary">{data.role}</div>}
      {data.routeConventions?.map((convention) => <div key={convention} className="font-h8 text-text-inactive-primary">{convention}</div>)}
      <Handle
        type="source"
        position={Position.Right}
        style={{ width: 8, height: 8, backgroundColor: "var(--color-text-primary)", border: "1px solid var(--color-background-primary)" }}
      />
    </div>
  );
}

// The graph builder emits these types; each one uses the same file renderer.
// Pass this stable object to React Flow's nodeTypes prop when the canvas is added.
export const fileGraphNodeTypes = {
  component: FileGraphNode,
  page: FileGraphNode,
  layout: FileGraphNode,
  "api-route": FileGraphNode,
  hook: FileGraphNode,
  utility: FileGraphNode,
  service: FileGraphNode,
  configuration: FileGraphNode,
  test: FileGraphNode,
  file: FileGraphNode,
} satisfies Record<GraphNodeType, typeof FileGraphNode> & NodeTypes;
