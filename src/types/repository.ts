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
