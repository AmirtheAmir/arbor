import type { ModuleAnalysisResult, ModuleRelationship } from "@/types/moduleRelationships";
import type { FileCategory, RepositoryFileClassification } from "@/types/repository";

export type GraphNodeType =
  | "component"
  | "page"
  | "layout"
  | "api-route"
  | "hook"
  | "utility"
  | "service"
  | "configuration"
  | "test"
  | "file";

export interface GraphNode {
  id: string;
  path: string;
  label: string;
  type: GraphNodeType;
  category: FileCategory;
  role?: string;
  routeConventions?: string[];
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

const nodeTypeByCategory: Record<FileCategory, GraphNodeType> = {
  Components: "component",
  Pages: "page",
  Layouts: "layout",
  "API Routes": "api-route",
  Hooks: "hook",
  Utilities: "utility",
  Services: "service",
  Configuration: "configuration",
  Tests: "test",
  "Render Boundaries": "component",
  Metadata: "file",
  Middleware: "service",
  "Server Actions": "service",
  State: "file",
  Types: "file",
  Styling: "file",
  Assets: "file",
  Content: "file",
  Database: "file",
  Infrastructure: "configuration",
  Generated: "file",
  Other: "file",
};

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
    nodes.push({ id, path: file.path, label: file.name, type: nodeTypeByCategory[file.category], category: file.category,
      ...(file.role ? { role: file.role } : {}),
      ...(file.routeConventions?.length ? { routeConventions: file.routeConventions } : {}),
    });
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
