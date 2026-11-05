"use client";

import { BaseEdge, EdgeLabelRenderer, type Edge, type EdgeProps, type EdgeTypes } from "@xyflow/react";
import { GRAPH_HORIZONTAL_GAP } from "@/components/organisms/RepositoryGraph/visualization/layoutGraph";
import { getGraphEdgePath } from "@/components/organisms/RepositoryGraph/visualization/prepareGraphView";
import styles from "./RepositoryGraphEdge.module.css";

export type RepositoryFlowEdge = Edge<{
  label: string;
  active?: boolean;
  route?: { path: string; labelX: number; labelY: number };
}, "relationship">;

/** Square elbows and an open arrow preserve the direction of each relationship. */
export function RepositoryGraphEdge({
  id, sourceX, sourceY, targetX, targetY, data, markerEnd,
}: EdgeProps<RepositoryFlowEdge>) {
  const { path, labelX, labelY } = data?.route ??
    getGraphEdgePath({ sourceX, sourceY, targetX, targetY, horizontalGap: GRAPH_HORIZONTAL_GAP });

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        style={{ stroke: data?.active ? "var(--color-stroke-accent)" : "var(--color-stroke-default)", strokeWidth: 1 }}
      />
      <EdgeLabelRenderer>
        <span
          className={`font-h8 ${styles.label} ${data?.active ? styles.active : ""}`}
          style={{ zIndex: data?.active ? 10 : 0,
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
        >
          {data?.label}
        </span>
      </EdgeLabelRenderer>
    </>
  );
}

export const repositoryGraphEdgeTypes = {
  relationship: RepositoryGraphEdge,
} satisfies EdgeTypes;
