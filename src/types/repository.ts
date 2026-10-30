export interface GitHubRepositoryResponse {
  name: string;
  owner: { login: string };
  full_name: string;
  description: string | null;
  language: string | null;
  default_branch: string;
  visibility: string;
  html_url: string;
  updated_at: string;
  [key: string]: unknown;
}

export interface RepositoryData {
  name: string;
  owner: string;
  fullName: string;
  description: string | null;
  primaryLanguage: string | null;
  defaultBranch: string;
  visibility: string;
  url: string;
  updatedAt: string;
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
}

export type RepositoryInputState =
  | { status: "idle"; url: string }
  | { status: "loading"; url: string; startedAt: number; progress: number }
  | { status: "success"; url: string; loadedRepository: LoadedRepository }
  | { status: "error"; url: string; error: string };
