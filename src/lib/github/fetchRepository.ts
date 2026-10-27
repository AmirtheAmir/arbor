import type { GitHubRepositoryResponse, RepositoryData } from "@/types/repository";

export function parseGitHubRepositoryUrl(value: string) {
  let url: URL;

  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }

  const parts = url.pathname.split("/").filter(Boolean);
  const owner = parts[0];
  const name = parts[1]?.replace(/\.git$/i, "");

  if (
    !["http:", "https:"].includes(url.protocol) ||
    !["github.com", "www.github.com"].includes(url.hostname.toLowerCase()) ||
    url.username ||
    url.password ||
    url.port ||
    parts.length !== 2 ||
    !owner ||
    !name ||
    !/^[a-z\d](?:[a-z\d-]*[a-z\d])?$/i.test(owner) ||
    !/^[a-z\d._-]+$/i.test(name)
  ) {
    return null;
  }

  return { owner, name };
}

export async function fetchRepository(
  owner: string,
  name: string,
): Promise<RepositoryData> {
  const response = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`,
    { headers: { Accept: "application/vnd.github+json" } },
  );

  if (!response.ok) {
    throw new Error(`GitHub request failed (${response.status}).`);
  }

  const repository = (await response.json()) as GitHubRepositoryResponse;
  const selected: RepositoryData = {
    name: repository.name,
    owner: repository.owner.login,
    fullName: repository.full_name,
    description: repository.description,
    primaryLanguage: repository.language,
    defaultBranch: repository.default_branch,
    visibility: repository.visibility,
    url: repository.html_url,
    updatedAt: repository.updated_at,
  };

  console.log("GitHub repository API response:", repository);
  console.log("Arbor repository fields:", selected);

  return selected;
}
