import type { ModuleAnalysisResult, ModuleRelationship } from "@/types/moduleRelationships";
import type { FileCategory, FileRole, RepositoryFileClassification } from "@/types/repository";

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

const nodeTypeByRole: Partial<Record<FileRole, GraphNodeType>> = {
  "UI component": "component",
  "Navigation component": "component",
  "Loading boundary": "component",
  "Error boundary": "component",
  "Global error boundary": "component",
  "Not-found boundary": "component",
  "Parallel route fallback": "component",
  "App Router page": "page",
  "Pages Router page": "page",
  "Root layout": "layout",
  "Nested layout": "layout",
  Template: "layout",
  "Pages Router app shell": "layout",
  "Pages Router document shell": "layout",
  "UI layout": "layout",
  "App Router HTTP handler": "api-route",
  "Pages Router API handler": "api-route",
  "API handler": "api-route",
  "React hook": "hook",
  "Utility module": "utility",
  "Service or client": "service",
  "Authentication service": "service",
  "HTTP client": "service",
  "Database client": "service",
  "Database access": "service",
  Worker: "service",
  "Scheduled job": "service",
  "Event consumer": "service",
  "Request proxy": "service",
  "Legacy middleware": "service",
  "Server action module": "service",
  "Project configuration": "configuration",
  "Container configuration": "configuration",
  "CI workflow": "configuration",
  "Deployment configuration": "configuration",
  Snapshot: "test",
  Fixture: "test",
  Mock: "test",
  Benchmark: "test",
  "End-to-end test": "test",
  "Automated test": "test",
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
    nodes.push({ id, path: file.path, label: file.name, type: nodeTypeByRole[file.role] ?? "file", category: file.category,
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
