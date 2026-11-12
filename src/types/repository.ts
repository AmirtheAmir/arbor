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

/** Canonical file identity within a repository; views can reference this path. */
export type RepositoryRelativePath = string;

export interface RepositoryTreeItem {
  name: string;
  path: RepositoryRelativePath;
  type: "file" | "directory";
  sha: string;
  isSubmodule?: boolean;
}

export interface RepositoryTree {
  sha: string;
  items: RepositoryTreeItem[];
}

export type FileCategory =
  | "UI"
  | "Routing"
  | "Application Logic"
  | "Business Logic"
  | "Data"
  | "API & Integration"
  | "Background Processing"
  | "Configuration"
  | "Testing"
  | "Assets"
  | "Content"
  | "Other";

export interface FileSourceEvidence {
  /** True only when the existing AST was inspected without syntax errors. */
  analyzed?: boolean;
  /** Primary category inferred directly from source behavior. */
  category?: FileCategory;
}

export type ClassifiedRepositoryFile = RepositoryTreeItem & {
  category: FileCategory;
  format: string;
  routeConventions?: string[];
};

export interface RepositoryFileClassification {
  /** One category per repository-relative file path. */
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

export type TechnologyCategory =
  | "Frameworks"
  | "Programming Languages"
  | "UI Libraries"
  | "Styling & CSS"
  | "Databases & Database Drivers"
  | "ORMs & Query Builders"
  | "Backend Frameworks"
  | "Authentication & Authorization"
  | "State Management"
  | "Data Fetching & API Clients"
  | "Testing & Quality Assurance"
  | "Build Tools & Bundlers"
  | "Infrastructure & Deployment"
  | "Cloud Services & SDKs"
  | "Analytics & Monitoring"
  | "Payments"
  | "Content Management Systems"
  | "Animation & Graphics"
  | "Developer Tools"
  | "Other recognized technologies";

/** One technology per entry; package names are exact, direct evidence only. */
export interface TechnologyRegistryEntry {
  readonly name: string;
  readonly category: TechnologyCategory;
  readonly packages: readonly [string, ...string[]];
}

export type TechnologyDependencyType = "runtime" | "development" | "both";
export type TechnologyConfidence = "direct" | "indirect";

export interface Technology {
  name: string;
  category: TechnologyCategory;
  /** Only matching packages declared in the root manifest, in registry order. */
  packages: string[];
  dependencyType: TechnologyDependencyType;
  confidence: TechnologyConfidence;
}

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
  | { status: "loading"; url: string; progress: number; loadedRepository?: LoadedRepository }
  | { status: "success"; url: string; loadedRepository: LoadedRepository }
  | { status: "error"; url: string };
