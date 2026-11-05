import type { ModuleAnalysisResult, ModuleRelationship } from "@/types/moduleRelationships";
import type { FileCategory, RepositoryFileClassification } from "@/types/repository";

export type GraphNodeType = "file";

export interface GraphNode {
  id: string;
  path: string;
  label: string;
  type: GraphNodeType;
  category: FileCategory;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: ModuleRelationship["kind"];
  moduleSpecifier: string;
}

export interface RepositoryGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/**
 * Turns classified repository files into nodes and resolved module links into
 * directed edges. File paths give nodes stable IDs across builds. Relationship
 * positions keep edge IDs unique when the same import appears more than once.
 * Links without both repository files are omitted to avoid dangling edges.
 */
export function buildGraph(
  classification: RepositoryFileClassification,
  modules: ModuleAnalysisResult,
): RepositoryGraph {
  const nodes: GraphNode[] = [];
  const nodeIdsByPath = new Map<string, string>();

  for (const file of classification.files) {
    if (file.type !== "file" || nodeIdsByPath.has(file.path)) continue;
    const id = `file:${file.path}`;
    nodeIdsByPath.set(file.path, id);
    nodes.push({ id, path: file.path, label: file.name, type: "file", category: file.category });
  }

  const edges: GraphEdge[] = [];
  modules.relationships.forEach((relationship, index) => {
    const source = nodeIdsByPath.get(relationship.from);
    const target = nodeIdsByPath.get(relationship.to);
    if (!source || !target) return;
    edges.push({
      id: `relationship:${index}`,
      source,
      target,
      type: relationship.kind,
      moduleSpecifier: relationship.moduleSpecifier,
    });
  });

  return { nodes, edges };
}
