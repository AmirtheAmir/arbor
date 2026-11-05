import { fetchRepository } from "@/components/organisms/RepositoryInput/github/fetchRepository";
import { fetchRepositoryFile } from "@/components/organisms/RepositoryInput/github/fetchRepositoryFile";
import { fetchRepositoryTree } from "@/components/organisms/RepositoryInput/github/fetchRepositoryTree";
import { detectTechStack } from "@/components/organisms/RepositoryDetail/analysis/detectTechStack";
import { classifyRepositoryFiles } from "@/components/organisms/RepositoryGraph/analysis/classifyRepositoryFiles";
import type { ModuleAnalysisResult } from "@/types/moduleRelationships";
import type { LoadedRepository, PackageManifest, RepositoryAnalysisResult, TechStack } from "@/types/repository";

/**
 * Coordinates the data needed for the repository view: metadata, tree,
 * file categories, technology detection, and module relationships.
 * The root package.json is read only when present. Module analysis is
 * supplemental, so a failed analysis request does not hide the repository.
 */
export async function loadRepository(owner: string, name: string): Promise<LoadedRepository> {
  const repository = await fetchRepository(owner, name);
  const tree = await fetchRepositoryTree(repository);
  let fileClassification = classifyRepositoryFiles(tree);

  console.log("Arbor repository file classification:", fileClassification);

  let techStack: TechStack = { technologies: [], dependencyCount: null };
  const packageFile = tree.items.find(
    (item) => item.path === "package.json" && item.type === "file",
  );

  if (packageFile) {
    const contents = await fetchRepositoryFile(repository, packageFile);
    const manifest = JSON.parse(contents) as PackageManifest;
    techStack = detectTechStack(manifest);
  }

  let moduleRelationships: ModuleAnalysisResult | null = null;
  let contextualGraph: LoadedRepository["contextualGraph"] = null;
  let entryPoints: LoadedRepository["entryPoints"] = [];
  let externalServices: LoadedRepository["externalServices"] = [];
  try {
    const response = await fetch("/api/analyze-modules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repository, tree }),
    });
    if (response.ok) {
      const analysis = (await response.json()) as RepositoryAnalysisResult;
      fileClassification = analysis.fileClassification;
      contextualGraph = analysis.contextualGraph;
      moduleRelationships = {
        imports: analysis.imports,
        exports: analysis.exports,
        relationships: analysis.relationships,
      };
      entryPoints = analysis.entryPoints;
      externalServices = analysis.externalServices;
      console.log("Arbor module relationships:", moduleRelationships);
    }
  } catch {
    // Module analysis is supplemental; repository details remain available.
  }

  return { repository, tree, techStack, fileClassification, moduleRelationships, contextualGraph, entryPoints, externalServices };
}
