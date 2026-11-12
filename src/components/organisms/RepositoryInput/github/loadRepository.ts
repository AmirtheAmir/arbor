import { fetchRepository } from "@/components/organisms/RepositoryInput/github/fetchRepository";
import { fetchRepositoryFile } from "@/components/organisms/RepositoryInput/github/fetchRepositoryFile";
import { fetchRepositoryTree } from "@/components/organisms/RepositoryInput/github/fetchRepositoryTree";
import { detectTechStack } from "@/components/organisms/RepositoryDetail/analysis/detectTechStack";
import { classifyRepositoryFiles } from "@/components/organisms/RepositoryGraph/analysis/classifyRepositoryFiles";
import { readRepositoryAnalysis, type RepositoryProgressStage } from "@/components/organisms/RepositoryInput/github/repositoryProgress";
import type { ModuleAnalysisResult } from "@/types/moduleRelationships";
import type { LoadedRepository, PackageManifest, TechStack } from "@/types/repository";

/**
 * Coordinates the data needed for the repository view: metadata, tree,
 * file categories, technology detection, and module relationships.
 * The root package.json is read only when present. Module analysis is
 * supplemental, so a failed analysis request does not hide the repository.
 */
export async function loadRepository(
  owner: string,
  name: string,
  onProgress?: (stage: RepositoryProgressStage) => void,
  signal?: AbortSignal,
): Promise<LoadedRepository> {
  signal?.throwIfAborted();
  const repository = await fetchRepository(owner, name);
  signal?.throwIfAborted();
  onProgress?.("repository");
  const tree = await fetchRepositoryTree(repository);
  signal?.throwIfAborted();
  let fileClassification = classifyRepositoryFiles(tree);
  onProgress?.("tree");

  let techStack: TechStack = { technologies: [], dependencyCount: null };
  const packageFile = tree.items.find(
    (item) => item.path === "package.json" && item.type === "file",
  );

  if (packageFile) {
    const contents = await fetchRepositoryFile(repository, packageFile);
    signal?.throwIfAborted();
    const manifest = JSON.parse(contents) as PackageManifest;
    techStack = detectTechStack(manifest);
  }
  onProgress?.("techStack");

  let moduleRelationships: ModuleAnalysisResult | null = null;
  let entryPoints: LoadedRepository["entryPoints"] = [];
  let externalServices: LoadedRepository["externalServices"] = [];
  let detailsReported = false;
  try {
    signal?.throwIfAborted();
    const response = await fetch("/api/analyze-modules", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
      body: JSON.stringify({ repository, tree }),
      signal,
    });
    if (response.ok) {
      const analysis = await readRepositoryAnalysis(response, (stage) => {
        if (stage === "details") detailsReported = true;
        onProgress?.(stage);
      });
      fileClassification = analysis.fileClassification;
      moduleRelationships = {
        imports: analysis.imports,
        exports: analysis.exports,
        relationships: analysis.relationships,
      };
      entryPoints = analysis.entryPoints;
      externalServices = analysis.externalServices;
    }
  } catch {
    signal?.throwIfAborted();
    // Module analysis is supplemental; repository details remain available.
  }
  // Supplemental analysis may be unavailable; the existing fallback is now ready
  // for graph layout. Never report graph completion from the data loader.
  signal?.throwIfAborted();
  if (!detailsReported) onProgress?.("details");

  return { repository, tree, techStack, fileClassification, moduleRelationships, entryPoints, externalServices };
}
