import type { GraphEdge, GraphNode, RepositoryGraph } from "@/components/organisms/RepositoryGraph/visualization/buildGraph";
import type { FileCategory } from "@/types/repository";

export type ContextualDirection = "outgoing" | "incoming";

export interface ContextualCategoryGroup {
  id: string;
  category: FileCategory;
  label: string;
  /** The file being explored, including when exploring its incoming references. */
  contextFileId: string;
  contextPath: string;
  direction: ContextualDirection;
  state: "collapsed" | "expanded";
  elementCount: number;
  memberFileIds: string[];
  membersByRole: { role: string; memberFileIds: string[] }[];
  relationshipIds: string[];
}

export interface ContextualConnection {
  id: string;
  source: string;
  target: string;
  type: GraphEdge["type"];
  aggregated: boolean;
  /** Provenance, rather than new file-to-file relationships. */
  relationshipIds: string[];
  references: string[];
  groupIds: string[];
}

export interface ContextualGraph {
  /** Canonical entities, once per repository-relative path, never copied into groups. */
  files: GraphNode[];
  relationships: GraphEdge[];
  groups: ContextualCategoryGroup[];
  rootFileIds: string[];
  exploredFileIds: string[];
  visibleFileIds: string[];
  visibleGroupIds: string[];
  connections: ContextualConnection[];
}

export interface ContextualGraphOptions {
  /** File IDs from buildGraph or repository-relative paths are accepted. */
  rootFileIds?: readonly string[];
  expandedFileIds?: readonly string[];
  expandedGroupIds?: readonly string[];
  directions?: readonly ContextualDirection[];
  maxDepth?: number;
}

export function contextualGroupId(fileId: string, direction: ContextualDirection, category: FileCategory): string {
  return `context:${JSON.stringify([fileId, direction, category])}`;
}

/**
 * Projects the existing file graph into contextual category groups. The canonical
 * relationships never change when a group toggles. Collapsed connections retain
 * their original relationship IDs and kinds; expanded connections use the actual
 * file endpoints. This module has no React Flow or layout dependency.
 */
export function buildContextualGraph(graph: RepositoryGraph, options: ContextualGraphOptions = {}): ContextualGraph {
  const filesByPath = new Map<string, GraphNode>();
  const inputIds = new Map<string, string | null>();
  for (const node of graph.nodes) {
    const id = `file:${node.path}`;
    if (!filesByPath.has(node.path)) filesByPath.set(node.path, { ...node, id });
    if (inputIds.has(node.id) && inputIds.get(node.id) !== id) inputIds.set(node.id, null);
    else if (!inputIds.has(node.id)) inputIds.set(node.id, id);
  }
  const files = [...filesByPath.values()].sort((left, right) => left.path.localeCompare(right.path));
  const filesById = new Map(files.map((file) => [file.id, file]));
  const fileId = (value: string): string | undefined => inputIds.has(value) ? inputIds.get(value) ?? undefined :
    filesByPath.get(value)?.id ?? (filesById.has(value) ? value : undefined);
  const relationships: GraphEdge[] = [];
  const seenRelationships = new Set<string>();
  const edgeIds = new Set<string>();
  for (const edge of graph.edges) {
    const source = fileId(edge.source);
    const target = fileId(edge.target);
    if (!source || !target) continue;
    const key = JSON.stringify([source, target, edge.type, edge.moduleSpecifier]);
    if (seenRelationships.has(key)) continue;
    seenRelationships.add(key);
    const id = edgeIds.has(edge.id) ? `relationship:${key}` : edge.id;
    edgeIds.add(id);
    relationships.push({ ...edge, id, source, target });
  }
  const edgesById = new Map(relationships.map((edge) => [edge.id, edge]));
  const directions = new Set<ContextualDirection>(options.directions ?? ["outgoing"]);
  const expandedGroups = new Set(options.expandedGroupIds ?? []);
  const groupsById = new Map<string, ContextualCategoryGroup>();
  const groupsByContext = new Map<string, ContextualCategoryGroup[]>();
  for (const edge of relationships) {
    for (const direction of directions) {
      const contextId = direction === "outgoing" ? edge.source : edge.target;
      const memberId = direction === "outgoing" ? edge.target : edge.source;
      const context = filesById.get(contextId)!;
      const member = filesById.get(memberId)!;
      const id = contextualGroupId(contextId, direction, member.category);
      let group = groupsById.get(id);
      if (!group) {
        group = { id, category: member.category, label: member.category, contextFileId: contextId,
          contextPath: context.path, direction, state: expandedGroups.has(id) ? "expanded" : "collapsed",
          elementCount: 0, memberFileIds: [], membersByRole: [], relationshipIds: [],
        };
        groupsById.set(id, group);
        const contextGroups = groupsByContext.get(contextId) ?? [];
        contextGroups.push(group);
        groupsByContext.set(contextId, contextGroups);
      }
      if (!group.memberFileIds.includes(memberId)) group.memberFileIds.push(memberId);
      if (!group.relationshipIds.includes(edge.id)) group.relationshipIds.push(edge.id);
    }
  }
  const groups = [...groupsById.values()].sort((left, right) => left.id.localeCompare(right.id));
  for (const group of groups) {
    group.memberFileIds.sort();
    group.elementCount = group.memberFileIds.length;
    const roles = new Map<string, string[]>();
    for (const id of group.memberFileIds) {
      const role = filesById.get(id)!.role ?? "Unclassified file";
      const members = roles.get(role) ?? [];
      members.push(id);
      roles.set(role, members);
    }
    group.membersByRole = [...roles].sort(([left], [right]) => left.localeCompare(right))
      .map(([role, memberFileIds]) => ({ role, memberFileIds }));
  }

  // Choose sources by default, then a representative for disconnected cycles.
  // Explicit roots allow a caller to focus exploration on any individual file.
  const covered = new Set<string>();
  const cover = (root: string) => {
    const queue = [root];
    for (let index = 0; index < queue.length; index += 1) {
      const id = queue[index];
      if (covered.has(id)) continue;
      covered.add(id);
      for (const group of groupsByContext.get(id) ?? []) queue.push(...group.memberFileIds);
    }
  };
  let roots: string[];
  if (options.rootFileIds) {
    roots = [...new Set(options.rootFileIds.map(fileId).filter((id): id is string => !!id))];
  } else {
    const referenced = new Set(relationships.map((edge) => directions.has("outgoing") ? edge.target : edge.source));
    roots = files.filter((file) => !referenced.has(file.id)).map((file) => file.id);
    for (const root of roots) cover(root);
    for (const file of files) if (!covered.has(file.id)) { roots.push(file.id); cover(file.id); }
  }

  const expandedFiles = new Set((options.expandedFileIds ?? []).map(fileId).filter((id): id is string => !!id));
  const visibleFiles = new Set(roots);
  const visibleGroups = new Set<string>();
  const explored = new Set<string>();
  const connections = new Map<string, ContextualConnection>();
  const maxDepth = options.maxDepth === undefined ? Infinity : Math.max(0, Math.floor(options.maxDepth));
  const queue = roots.map((id) => ({ id, depth: 0 }));
  for (let index = 0; index < queue.length; index += 1) {
    const { id, depth } = queue[index];
    if (explored.has(id) || depth > maxDepth) continue;
    explored.add(id);
    for (const group of groupsByContext.get(id) ?? []) {
      visibleGroups.add(group.id);
      if (group.state === "collapsed") {
        const byKind = new Map<GraphEdge["type"], GraphEdge[]>();
        for (const edgeId of group.relationshipIds) {
          const edge = edgesById.get(edgeId)!;
          const edges = byKind.get(edge.type) ?? [];
          edges.push(edge); byKind.set(edge.type, edges);
        }
        for (const [type, edges] of byKind) {
          const connectionId = `aggregate:${JSON.stringify([group.id, type])}`;
          connections.set(connectionId, { id: connectionId,
            source: group.direction === "outgoing" ? id : group.id,
            target: group.direction === "outgoing" ? group.id : id,
            type, aggregated: true, relationshipIds: edges.map((edge) => edge.id),
            references: [...new Set(edges.map((edge) => edge.moduleSpecifier))], groupIds: [group.id],
          });
        }
      } else {
        for (const member of group.memberFileIds) {
          visibleFiles.add(member);
          if (expandedFiles.has(member) && depth < maxDepth) queue.push({ id: member, depth: depth + 1 });
        }
        for (const edgeId of group.relationshipIds) {
          const edge = edgesById.get(edgeId)!;
          const existing = connections.get(edge.id);
          if (existing) { if (!existing.groupIds.includes(group.id)) existing.groupIds.push(group.id); continue; }
          connections.set(edge.id, { id: edge.id, source: edge.source, target: edge.target, type: edge.type,
            aggregated: false, relationshipIds: [edge.id], references: [edge.moduleSpecifier], groupIds: [group.id],
          });
        }
      }
    }
  }
  return { files, relationships, groups, rootFileIds: roots, exploredFileIds: [...explored],
    visibleFileIds: [...visibleFiles], visibleGroupIds: [...visibleGroups], connections: [...connections.values()],
  };
}
