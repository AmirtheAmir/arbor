import type { ModuleAnalysisResult } from "@/types/moduleRelationships";
import type { ContextualGraph } from "@/components/organisms/RepositoryGraph/visualization/buildContextualGraph";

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

export interface FileRolesByCategory {
  UI:
    | "UI component"
    | "Navigation component"
    | "UI layout"
    | "Global stylesheet"
    | "Scoped stylesheet"
    | "Stylesheet";
  Routing:
    | "App Router page"
    | "Pages Router page"
    | "Root layout"
    | "Nested layout"
    | "Template"
    | "Pages Router app shell"
    | "Pages Router document shell"
    | "Loading boundary"
    | "Error boundary"
    | "Global error boundary"
    | "Not-found boundary"
    | "Parallel route fallback"
    | "Sitemap metadata"
    | "Robots metadata"
    | "Manifest metadata"
    | "Open Graph image metadata"
    | "Twitter image metadata"
    | "Icon metadata"
    | "Apple-icon metadata"
    | "Favicon metadata";
  "Application Logic":
    | "React hook"
    | "React context"
    | "React provider"
    | "Store"
    | "Reducer"
    | "State management"
    | "Utility module"
    | "Server action module";
  "Business Logic": "Domain rule" | "Use case";
  Data:
    | "Ambient type declaration"
    | "Type contract"
    | "SQL migration"
    | "SQL schema or query"
    | "ORM schema"
    | "ORM configuration"
    | "Database migration"
    | "Database schema"
    | "Database client"
    | "Database access"
    | "Validation schema"
    | "JSON schema"
    | "JSON data"
    | "Structured data"
    | "Persistence adapter"
    | "Localization catalog"
    | "Generated types";
  "API & Integration":
    | "App Router HTTP handler"
    | "Pages Router API handler"
    | "Request proxy"
    | "Legacy middleware"
    | "Service or client"
    | "API handler"
    | "Authentication service"
    | "HTTP client"
    | "Generated API client";
  "Background Processing": "Worker" | "Scheduled job" | "Event consumer";
  Configuration:
    | "Project configuration"
    | "Container configuration"
    | "CI workflow"
    | "Deployment configuration";
  Testing: "Snapshot" | "Fixture" | "Mock" | "Benchmark" | "End-to-end test" | "Automated test";
  Assets: "SVG asset" | "Image asset" | "Font asset" | "Audio asset" | "Video asset";
  Content: "Markdown document" | "MDX content";
  Other: "Vendored file" | "Build output" | "Generated file" | "Unclassified file";
}

export type FileRole = FileRolesByCategory[FileCategory];

export type FileClassificationAttributes = {
  [Category in FileCategory]: {
    category: Category;
    role: FileRolesByCategory[Category];
  };
}[FileCategory];

export interface FileSourceEvidence {
  /** True only when the existing AST was inspected without syntax errors. */
  analyzed?: boolean;
  semanticRoles?: FileClassificationAttributes[];
  hasUseServerDirective?: boolean;
  declarationsOnly?: boolean;
  createsContext?: boolean;
  providesContext?: boolean;
}

export type ClassifiedRepositoryFile = RepositoryTreeItem & FileClassificationAttributes & {
  format: string;
  /** Additional source-backed responsibilities; primary counts stay exclusive. */
  secondaryRoles?: FileClassificationAttributes[];
  routeConventions?: string[];
};

export interface RepositoryFileClassification {
  /** One classification per path; future contextual groups can reference paths. */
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
  contextualGraph: ContextualGraph;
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
  contextualGraph: ContextualGraph | null;
  entryPoints: RepositoryEntryPoint[];
  externalServices: ExternalService[];
}

export type RepositoryInputState =
  | { status: "idle"; url: string }
  | { status: "loading"; url: string; startedAt: number; progress: number }
  | { status: "success"; url: string; loadedRepository: LoadedRepository }
  | { status: "error"; url: string };
