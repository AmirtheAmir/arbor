import { fetchRepository } from "@/lib/github/fetchRepository";
import { fetchRepositoryFile } from "@/lib/github/fetchRepositoryFile";
import { fetchRepositoryTree } from "@/lib/github/fetchRepositoryTree";
import { detectTechStack } from "@/lib/analysis/detectTechStack";
import type { LoadedRepository, PackageManifest, TechStack } from "@/types/repository";

export async function loadRepository(owner: string, name: string): Promise<LoadedRepository> {
  const repository = await fetchRepository(owner, name);
  const tree = await fetchRepositoryTree(repository);

  console.log("Arbor repository file tree:", tree);

  let techStack: TechStack = { technologies: [], dependencyCount: null };
  const packageFile = tree.items.find(
    (item) => item.path === "package.json" && item.type === "file",
  );

  if (packageFile) {
    const contents = await fetchRepositoryFile(repository, packageFile);
    const manifest = JSON.parse(contents) as PackageManifest;
    techStack = detectTechStack(manifest);
  }

  console.log("Arbor detected technologies:", techStack.technologies);
  return { repository, tree, techStack };
}
