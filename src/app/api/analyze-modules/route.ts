import { Project } from "ts-morph";
import { analyzeModuleRelationships, createRepositoryReferenceResolver, relationshipKindForImport } from "@/components/organisms/RepositoryGraph/analysis/analyzeModuleRelationships";
import { analyzeResourceRelationships, deduplicateRelationships, isRepositoryAnalysisTextFile } from "@/components/organisms/RepositoryGraph/analysis/analyzeResourceRelationships";
import { analyzeFileSourceEvidence } from "@/components/organisms/RepositoryGraph/analysis/analyzeFileSourceEvidence";
import { classifyRepositoryFiles } from "@/components/organisms/RepositoryGraph/analysis/classifyRepositoryFiles";
import { detectEntryPoints } from "@/components/organisms/RepositoryDetail/analysis/detectEntryPoints";
import { detectExternalServices } from "@/components/organisms/RepositoryDetail/analysis/detectExternalServices";
import { RepositoryArchiveLimitError } from "@/components/organisms/RepositoryInput/github/extractRepositoryArchive";
import { fetchRepositoryArchive } from "@/components/organisms/RepositoryInput/github/fetchRepositoryArchive";
import { buildGraph } from "@/components/organisms/RepositoryGraph/visualization/buildGraph";
import { buildContextualGraph } from "@/components/organisms/RepositoryGraph/visualization/buildContextualGraph";
import type { ModuleAliasConfig, ModuleSourceFile } from "@/types/moduleRelationships";
import type { RepositoryTree, RepositoryTreeItem } from "@/types/repository";

const SOURCE_EXTENSION = /\.(?:[cm]?[jt]s|[jt]sx)$/i;
const MAX_CONCURRENT_ANALYSES = 2;
let activeAnalyses = 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isTreeItem(value: unknown): value is RepositoryTreeItem {
  return isRecord(value) &&
    typeof value.name === "string" &&
    typeof value.path === "string" &&
    typeof value.sha === "string" &&
    (value.type === "file" || value.type === "directory");
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  if (
    !isRecord(body) ||
    !isRecord(body.repository) ||
    typeof body.repository.owner !== "string" ||
    typeof body.repository.name !== "string" ||
    typeof body.repository.defaultBranch !== "string" ||
    !isRecord(body.tree) ||
    typeof body.tree.sha !== "string" ||
    !Array.isArray(body.tree.items) ||
    !body.tree.items.every(isTreeItem)
  ) {
    return Response.json({ error: "Invalid repository or file tree." }, { status: 400 });
  }

  if (activeAnalyses >= MAX_CONCURRENT_ANALYSES) {
    return Response.json({ error: "Too many archive analyses are running." }, { status: 429 });
  }

  const repository = {
    owner: body.repository.owner,
    name: body.repository.name,
    defaultBranch: body.repository.defaultBranch,
  };
  const tree = body.tree as unknown as RepositoryTree;
  const sourcePaths = new Set(tree.items.filter(
    (item) => item.type === "file" && isRepositoryAnalysisTextFile(item.path),
  ).map((item) => item.path));
  let sourceFiles: ModuleSourceFile[] = [];
  let config: ModuleAliasConfig | undefined;
  activeAnalyses += 1;

  try {
    if (sourcePaths.size > 0) {
      ({ sourceFiles, config } = await fetchRepositoryArchive(repository, sourcePaths));
    }

    const project = new Project({ useInMemoryFileSystem: true, skipLoadingLibFiles: true,
      compilerOptions: { allowJs: true },
    });
    const repositoryPaths = tree.items.filter((item) => item.type === "file").map((item) => item.path);
    const moduleSources = sourceFiles.filter((file) => SOURCE_EXTENSION.test(file.path));
    const moduleRelationships = analyzeModuleRelationships(
      moduleSources,
      repositoryPaths,
      config,
      project,
    );
    const resourceRelationships = analyzeResourceRelationships(sourceFiles, repositoryPaths, project,
      createRepositoryReferenceResolver(new Set(repositoryPaths), config), relationshipKindForImport);
    moduleRelationships.relationships = deduplicateRelationships([
      ...moduleRelationships.relationships, ...resourceRelationships,
    ]);
    const sourceEvidence = analyzeFileSourceEvidence(moduleSources, project);
    const fileClassification = classifyRepositoryFiles(tree, sourceEvidence);
    const entryPoints = detectEntryPoints(tree, fileClassification, moduleRelationships);
    const externalServices = detectExternalServices(moduleSources, moduleRelationships, project);
    const contextualGraph = buildContextualGraph(buildGraph(fileClassification, moduleRelationships));
    return Response.json({ ...moduleRelationships, fileClassification, entryPoints, externalServices, contextualGraph });
  } catch (error) {
    const status = error instanceof RepositoryArchiveLimitError
      ? 413
      : error instanceof Error && (error.name === "AbortError" || "code" in error && error.code === "ABORT_ERR")
        ? 504
        : 502;
    return Response.json(
      { error: error instanceof Error ? error.message : "Module analysis failed." },
      { status },
    );
  } finally {
    for (const file of sourceFiles) file.content = "";
    sourceFiles.length = 0;
    if (config) config.content = "";
    activeAnalyses -= 1;
  }
}
