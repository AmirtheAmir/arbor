import type { RepositoryData, RepositoryTreeItem } from "@/types/repository";

interface GitHubBlobResponse {
  content: string;
  encoding: string;
}

export async function fetchRepositoryFile(
  repository: RepositoryData,
  file: RepositoryTreeItem,
): Promise<string> {
  if (file.type !== "file") {
    throw new Error(`${file.path} is not a file.`);
  }

  const response = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}/git/blobs/${encodeURIComponent(file.sha)}`,
    { headers: { Accept: "application/vnd.github+json" } },
  );

  if (!response.ok) {
    throw new Error(`GitHub file request failed for ${file.path} (${response.status}).`);
  }

  const blob = (await response.json()) as GitHubBlobResponse;
  if (blob.encoding !== "base64" || typeof blob.content !== "string") {
    throw new Error(`GitHub returned unsupported content for ${file.path}.`);
  }

  const binary = atob(blob.content.replace(/\s/g, ""));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
