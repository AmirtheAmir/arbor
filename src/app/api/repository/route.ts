import { detectTechStack } from "@/lib/analysis/techStack";
import { analyzeRepository } from "@/lib/analysis/repository";
import { fetchPackageJson, fetchRepositoryFiles } from "@/lib/github/files";
import { fetchRepositoryMetadata, GitHubRequestError, parseRepositoryUrl } from "@/lib/github/repository";

export async function GET(request: Request) {
  // Read the URL sent by the page and check that it is valid.
  const repositoryUrl = new URL(request.url).searchParams.get("url") ?? "";
  const parsed = parseRepositoryUrl(repositoryUrl);

  if (!parsed) {
    return Response.json(
      { error: "Enter a GitHub repository URL like https://github.com/owner/repo." },
      { status: 400 },
    );
  }

  try {
    // First get the details, including the name of the default branch.
    const repository = await fetchRepositoryMetadata(parsed.owner, parsed.repo);
    // Then get the files and folders from that branch.
    const tree = await fetchRepositoryFiles(parsed.owner, parsed.repo, repository.defaultBranch);
    // Read package.json when it exists at the repository root.
    const hasPackageJson = tree.files.some((file) => file.path === "package.json" && file.type === "file");
    const packageJson = hasPackageJson
      ? await fetchPackageJson(parsed.owner, parsed.repo, repository.defaultBranch)
      : null;
    // Combine clues from file names and dependencies.
    const techStack = detectTechStack(tree.files, packageJson);
    const connections = await analyzeRepository(parsed.owner, parsed.repo, repository.defaultBranch, tree.files);

    return Response.json({ repository, ...tree, hasPackageJson, techStack, connections });
  } catch (error) {
    // Send known GitHub errors back with their message and status.
    if (error instanceof GitHubRequestError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    // Handle network errors or an unreadable GitHub response.
    return Response.json({ error: "Could not fetch the repository." }, { status: 502 });
  }
}
