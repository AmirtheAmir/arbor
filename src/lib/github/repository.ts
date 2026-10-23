import type { RepositoryInfo } from "@/types/repository-details";

// The fields we read from GitHub's repository response.
type GitHubRepository = {
  name: string;
  owner: { login: string };
  description: string | null;
  language: string | null;
  default_branch: string;
  stargazers_count: number;
  html_url: string;
};

// Keep an error message and HTTP status together for the API route.
export class GitHubRequestError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

// Check the URL and get its owner and repository name.
export function parseRepositoryUrl(value: string) {
  try {
    const url = new URL(value.trim());
    // Split /owner/repo into two parts.
    const parts = url.pathname.split("/").filter(Boolean);

    // Accept only a simple HTTPS GitHub repository URL.
    if (
      url.protocol !== "https:" ||
      url.hostname.toLowerCase() !== "github.com" ||
      url.port ||
      url.search ||
      url.hash ||
      parts.length !== 2
    ) {
      return null;
    }

    const [owner, rawRepo] = parts;
    // GitHub URLs can end in .git, so remove it if present.
    const repo = rawRepo.replace(/\.git$/i, "");

    // Reject names with unexpected characters.
    if (!/^[a-z\d-]+$/i.test(owner) || !/^[a-z\d._-]+$/i.test(repo)) {
      return null;
    }

    return { owner, repo };
  } catch {
    return null;
  }
}

// Fetch the repository's basic information from GitHub.
export async function fetchRepositoryMetadata(owner: string, repo: string) {
  const response = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" },
  );

  // Give common GitHub errors clear messages.
  if (!response.ok) {
    if (response.status === 404) {
      throw new GitHubRequestError("Repository not found. Check the URL or make sure it is public.", 404);
    }
    if (response.status === 403 || response.status === 429) {
      throw new GitHubRequestError("GitHub's API rate limit was reached. Please try again later.", 429);
    }
    throw new GitHubRequestError(`GitHub request failed (${response.status}).`, 502);
  }

  const data: GitHubRepository = await response.json();
  // Return only the details the page needs.
  const repository: RepositoryInfo = {
    name: data.name,
    owner: data.owner.login,
    description: data.description,
    lang: data.language,
    defaultBranch: data.default_branch,
    stars: data.stargazers_count,
    url: data.html_url,
  };

  return repository;
}
