import type {
  GitHubTreeResponse,
  RepositoryData,
  RepositoryTree,
  RepositoryTreeItem,
} from "@/types/repository";
import { MAX_REPOSITORY_TREE_ENTRIES } from "@/lib/repositoryLimits";

/**
 * Fetches the default branch's recursive Git tree for file discovery.
 * A truncated or malformed response is rejected because downstream analysis
 * assumes it has the complete path list. GitHub blobs become files; tree and
 * commit entries become directories, with commits marked as submodules.
 */
export async function fetchRepositoryTree(
  repository: Pick<RepositoryData, "owner" | "name" | "defaultBranch">,
): Promise<RepositoryTree> {
  const { owner, name, defaultBranch } = repository;
  const response = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`,
    { headers: { Accept: "application/vnd.github+json" } },
  );

  if (!response.ok) {
    throw new Error(`GitHub tree request failed (${response.status}).`);
  }

  const data = (await response.json()) as GitHubTreeResponse;

  if (data.truncated === true) {
    throw new Error(
      `GitHub returned a truncated file tree for ${owner}/${name}.`,
    );
  }

  if (
    data.truncated !== false ||
    !Array.isArray(data.tree) ||
    typeof data.sha !== "string"
  ) {
    throw new Error("GitHub returned an invalid file tree response.");
  }

  if (data.tree.length > MAX_REPOSITORY_TREE_ENTRIES) {
    throw new Error("Repository exceeds the 10,000 tree-entry limit.");
  }

  const items: RepositoryTreeItem[] = data.tree.map((entry) => {
    if (
      typeof entry.path !== "string" ||
      typeof entry.sha !== "string" ||
      !["blob", "tree", "commit"].includes(entry.type)
    ) {
      throw new Error("GitHub returned an unsupported file tree item.");
    }

    return {
      name: entry.path.slice(entry.path.lastIndexOf("/") + 1),
      path: entry.path,
      type: entry.type === "blob" ? "file" : "directory",
      sha: entry.sha,
      ...(entry.type === "commit" && { isSubmodule: true }),
    };
  });

  return { sha: data.sha, items };
}
