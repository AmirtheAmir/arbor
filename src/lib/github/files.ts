import { GitHubRequestError } from "@/lib/github/repository";
import type { RepositoryFile } from "@/types/repository-entry";

// The fields we read from GitHub's recursive tree response.
type GitHubTree = {
  tree: { path: string; type: "blob" | "tree" | "commit"; size?: number }[];
  truncated: boolean;
};

// The dependency sections we read from package.json.
export type PackageDependencies = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
};

// Fetch all file and folder paths on the default branch.
export async function fetchRepositoryFiles(owner: string, repo: string, branch: string) {
  const response = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" },
  );

  if (!response.ok) {
    // A second GitHub request can also hit the rate limit.
    if (response.status === 403 || response.status === 429) {
      throw new GitHubRequestError("GitHub's API rate limit was reached. Please try again later.", 429);
    }
    throw new GitHubRequestError(`Could not fetch the repository file tree (${response.status}).`, 502);
  }

  const data: GitHubTree = await response.json();
  // Rename GitHub's object types to words that are easier to read.
  const files: RepositoryFile[] = data.tree.map((entry) => ({
    path: entry.path,
    type: entry.type === "tree" ? "folder" : entry.type === "commit" ? "submodule" : "file",
    size: entry.size ?? null,
  }));

  return { files, truncated: data.truncated };
}

// Fetch and read the root package.json from the default branch.
export async function fetchPackageJson(owner: string, repo: string, branch: string) {
  const response = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/package.json?ref=${encodeURIComponent(branch)}`,
    { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" },
  );

  if (!response.ok) {
    if (response.status === 403 || response.status === 429) {
      throw new GitHubRequestError("GitHub's API rate limit was reached. Please try again later.", 429);
    }
    throw new GitHubRequestError(`Could not fetch package.json (${response.status}).`, 502);
  }

  const data: { content?: string; encoding?: string } = await response.json();
  // GitHub sends small files as base64, so decode the real JSON text.
  if (data.encoding !== "base64" || !data.content) {
    throw new GitHubRequestError("Could not read package.json from GitHub.", 502);
  }

  try {
    return JSON.parse(Buffer.from(data.content, "base64").toString("utf8")) as PackageDependencies;
  } catch {
    throw new GitHubRequestError("package.json is not valid JSON.", 502);
  }
}

// Fetch a public source file as text from the same branch as the tree.
export async function fetchRepositorySource(owner: string, repo: string, branch: string, filePath: string) {
  const encodedPath = filePath.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(
    `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${encodedPath}`,
    { cache: "no-store" },
  );

  if (!response.ok) {
    throw new GitHubRequestError(`Could not fetch source file ${filePath} (${response.status}).`, 502);
  }

  return response.text();
}
