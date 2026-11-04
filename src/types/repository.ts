import type { ModuleAnalysisResult } from "@/types/moduleRelationships";

export interface GitHubRepositoryResponse {
  name: string;
  owner: { login: string };
  default_branch: string;
  visibility: string;
}

export interface RepositoryData {
  name: string;
  owner: string;
  defaultBranch: string;
  visibility: string;
}

export interface GitHubTreeEntry {
  path: string;
  type: "blob" | "tree" | "commit";
  sha: string;
}

export interface GitHubTreeResponse {
  sha: string;
  tree: GitHubTreeEntry[];
  truncated: boolean;
}

export interface RepositoryTreeItem {
  name: string;
  path: string;
  type: "file" | "directory";
  sha: string;
  isSubmodule?: boolean;
}

export interface RepositoryTree {
  sha: string;
  items: RepositoryTreeItem[];
}

export type FileCategory =
  | "Components"
  | "Pages"
  | "Layouts"
  | "API Routes"
  | "Hooks"
  | "Utilities"
  | "Services"
  | "Configuration"
  | "Tests"
  | "Render Boundaries"
  | "Metadata"
  | "Middleware"
  | "Server Actions"
  | "State"
  | "Types"
  | "Styling"
  | "Assets"
  | "Content"
  | "Database"
  | "Infrastructure"
  | "Generated"
  | "Other";

export interface FileSourceEvidence {
  hasUseServerDirective?: boolean;
  declarationsOnly?: boolean;
  createsContext?: boolean;
  providesContext?: boolean;
}

export interface ClassifiedRepositoryFile extends RepositoryTreeItem {
  category: FileCategory;
  role: string;
  routeConventions?: string[];
}

export interface RepositoryFileClassification {
  files: ClassifiedRepositoryFile[];
  counts: Record<FileCategory, number>;
}

export type EntryPointType = "Page" | "API Route" | "Application Entry";

export interface RepositoryEntryPoint {
  path: string;
  type: EntryPointType;
  route: string | null;
}

export interface ExternalService {
  name: string;
  category: "External Service" | "HTTP Client" | "Database Tooling";
  operations: string[];
  filePaths: string[];
}

export interface RepositoryAnalysisResult extends ModuleAnalysisResult {
  fileClassification: RepositoryFileClassification;
  entryPoints: RepositoryEntryPoint[];
  externalServices: ExternalService[];
}

export type Technology =
  | "React"
  | "Next.js"
  | "Vue"
  | "Angular"
  | "Svelte"
  | "TypeScript"
  | "Tailwind CSS"
  | "Vite";

export interface TechStack {
  technologies: Technology[];
  dependencyCount: number | null;
}

export interface PackageManifest {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

export interface LoadedRepository {
  repository: RepositoryData;
  tree: RepositoryTree;
  techStack: TechStack;
  fileClassification: RepositoryFileClassification;
  moduleRelationships: ModuleAnalysisResult | null;
  entryPoints: RepositoryEntryPoint[];
  externalServices: ExternalService[];
}

export type RepositoryInputState =
  | { status: "idle"; url: string }
  | { status: "loading"; url: string; startedAt: number; progress: number }
  | { status: "success"; url: string; loadedRepository: LoadedRepository }
  | { status: "error"; url: string };
