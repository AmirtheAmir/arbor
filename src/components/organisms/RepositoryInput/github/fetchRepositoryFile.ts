import type { RepositoryData, RepositoryTreeItem } from "@/types/repository";

interface GitHubBlobResponse {
  content: string;
  encoding: string;
}

/**
 * Reads a tree item's contents through GitHub's blob endpoint using its SHA.
 * The type check prevents directory entries from being requested as files.
 * GitHub sends blob contents as base64, so the response is validated, decoded
 * to bytes, then decoded as UTF-8 text for callers such as manifest parsing.
 */
export async function fetchRepositoryFile(
  repository: Pick<RepositoryData, "owner" | "name">,
  file: Pick<RepositoryTreeItem, "path" | "type" | "sha">,
): Promise<string> {
  if (file.type !== "file") {
    throw new Error(`${file.path} is not a file.`);
  }

  const response = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}/git/blobs/${encodeURIComponent(file.sha)}`,
    { headers: { Accept: "application/vnd.github+json" } },
  );

  if (!response.ok) {
    const details = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    const reason = details?.message ? `: ${details.message}` : ".";
    throw new Error(
      `GitHub file request failed for ${file.path} (${response.status})${reason}`,
    );
  }

  const blob = (await response.json()) as GitHubBlobResponse;
  if (blob.encoding !== "base64" || typeof blob.content !== "string") {
    throw new Error(`GitHub returned unsupported content for ${file.path}.`);
  }

  const binary = atob(blob.content.replace(/\s/g, ""));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
