import type {
  GitHubTreeResponse,
  RepositoryData,
  RepositoryTree,
  RepositoryTreeItem,
} from "@/types/repository";

export async function fetchRepositoryTree(
  repository: RepositoryData,
): Promise<RepositoryTree> {
  const { owner, name, defaultBranch } = repository;
  const response = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`,
    { headers: { Accept: "application/vnd.github+json" } },
  );
  // this will tell the github to Give me the files and folders belonging to this repository's default branch.

  if (!response.ok) {
    throw new Error(`GitHub tree request failed (${response.status}).`);
  }

  const data = (await response.json()) as GitHubTreeResponse;

  // A truncated response is only part of the repository, so it cannot be used as a complete tree.
  if (data.truncated === true) {
    throw new Error(`GitHub returned a truncated file tree for ${owner}/${name}.`);
  }

  if (data.truncated !== false || !Array.isArray(data.tree) || typeof data.sha !== "string") {
    throw new Error("GitHub returned an invalid file tree response.");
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
      // A submodule is a directory-like entry whose contents live in another repository.
      ...(entry.type === "commit" && { isSubmodule: true }),
    };
  });

  return { sha: data.sha, items };
}
