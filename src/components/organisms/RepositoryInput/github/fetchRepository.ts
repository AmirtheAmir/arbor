import type {
  GitHubRepositoryResponse,
  RepositoryData,
} from "@/types/repository";

/**
 * Accepts a GitHub repository address and extracts its owner and name.
 * The URL parser handles whitespace and URL syntax; the checks below reject
 * credentials, ports, extra path segments, and names GitHub cannot use.
 * Returning null lets the input form report an invalid address without a request.
 */
export function parseGitHubRepositoryUrl(value: string) {
  let url: URL;

  try {
    url = new URL(`https://${value.trim()}`);
  } catch {
    return null;
  }

  const parts = url.pathname.split("/").filter(Boolean);
  const owner = parts[0];
  const name = parts[1]?.replace(/\.git$/i, "");

  if (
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

/**
 * Loads the small set of repository details the rest of Arbor needs.
 * Path components are encoded before calling GitHub's repository API, and the
 * response is reduced to RepositoryData so callers do not depend on the full API shape.
 */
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
  return {
    name: repository.name,
    owner: repository.owner.login,
    defaultBranch: repository.default_branch,
    visibility: repository.visibility,
  };
}
