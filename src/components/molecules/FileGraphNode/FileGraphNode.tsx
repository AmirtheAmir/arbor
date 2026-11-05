"use client";

import { useEffect } from "react";
import { Handle, Position, useUpdateNodeInternals, type Node, type NodeProps, type NodeTypes } from "@xyflow/react";
import type { GraphNodeType } from "@/components/organisms/RepositoryGraph/visualization/buildGraph";
import type { FileCategory } from "@/types/repository";
import styles from "./FileGraphNode.module.css";

export interface FileGraphPort {
  id: string;
  offset: number;
}

export type FileFlowNode = Node<
  { label: string; category: FileCategory; path: string; index: number; active?: boolean;
    sourcePorts?: FileGraphPort[]; targetPorts?: FileGraphPort[] },
  GraphNodeType
>;

/** A fixed-size file card; graph selection also activates its direct neighbors. */
export function FileGraphNode({ id, data, selected }: NodeProps<FileFlowNode>) {
  const updateNodeInternals = useUpdateNodeInternals();
  const portSignature = JSON.stringify([data.sourcePorts, data.targetPorts]);
  useEffect(() => {
    updateNodeInternals(id);
  }, [id, portSignature, updateNodeInternals]);

  return (
    <div
      title={data.path}
      className={`${styles.node} ${data.active || selected ? styles.active : ""}`}
    >
      {data.targetPorts?.map((port) => (
        <Handle
          key={port.id}
          id={port.id}
          type="target"
          position={Position.Left}
          className={styles.handle}
          style={{ top: port.offset }}
          isConnectable={false}
        />
      ))}
      <div className={styles.main}>
        <span className={`font-h8 ${styles.number}`}>{data.index}</span>
        <div className={styles.titles}>
          <div className={`font-h8 ${styles.label}`}>{data.label}</div>
          <div className={`font-h8 uppercase ${styles.category}`}>{data.category}</div>
        </div>
      </div>
      {data.sourcePorts?.map((port) => (
        <Handle
          key={port.id}
          id={port.id}
          type="source"
          position={Position.Right}
          className={styles.handle}
          style={{ top: port.offset }}
          isConnectable={false}
        />
      ))}
    </div>
  );
}

export const fileGraphNodeTypes = {
  file: FileGraphNode,
} satisfies Record<GraphNodeType, typeof FileGraphNode> & NodeTypes;
