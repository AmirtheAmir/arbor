import { Project } from "ts-morph";
import {
  analyzeModuleRelationships,
  createRepositoryReferenceResolver,
  relationshipKindForImport,
} from "@/components/organisms/RepositoryGraph/analysis/analyzeModuleRelationships";
import {
  analyzeResourceRelationships,
  deduplicateRelationships,
  isRepositoryAnalysisTextFile,
} from "@/components/organisms/RepositoryGraph/analysis/analyzeResourceRelationships";
import { analyzeFileSourceEvidence } from "@/components/organisms/RepositoryGraph/analysis/analyzeFileSourceEvidence";
import { classifyRepositoryFiles } from "@/components/organisms/RepositoryGraph/analysis/classifyRepositoryFiles";
import { detectEntryPoints } from "@/components/organisms/RepositoryDetail/analysis/detectEntryPoints";
import { detectExternalServices } from "@/components/organisms/RepositoryDetail/analysis/detectExternalServices";
import { RepositoryArchiveLimitError } from "@/components/organisms/RepositoryInput/github/extractRepositoryArchive";
import { fetchRepositoryArchive } from "@/components/organisms/RepositoryInput/github/fetchRepositoryArchive";
import type {
  ModuleAliasConfig,
  ModuleSourceFile,
} from "@/types/moduleRelationships";
import type { RepositoryAnalysisResult, RepositoryTree, RepositoryTreeItem } from "@/types/repository";
import type { AnalysisProgressStage, RepositoryAnalysisEvent } from "@/components/organisms/RepositoryInput/github/repositoryProgress";

const SOURCE_EXTENSION = /\.(?:[cm]?[jt]s|[jt]sx)$/i;
const MAX_CONCURRENT_ANALYSES = 2;
let activeAnalyses = 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isTreeItem(value: unknown): value is RepositoryTreeItem {
  return (
    isRecord(value) &&
    typeof value.name === "string" &&
    typeof value.path === "string" &&
    typeof value.sha === "string" &&
    (value.type === "file" || value.type === "directory")
  );
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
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
    return Response.json(
      { error: "Invalid repository or file tree." },
      { status: 400 },
    );
  }

  if (activeAnalyses >= MAX_CONCURRENT_ANALYSES) {
    return Response.json(
      { error: "Too many archive analyses are running." },
      { status: 429 },
    );
  }

  const repository = {
    owner: body.repository.owner,
    name: body.repository.name,
    defaultBranch: body.repository.defaultBranch,
  };
  const tree = body.tree as unknown as RepositoryTree;
  const sourcePaths = new Set(
    tree.items
      .filter(
        (item) =>
          item.type === "file" && isRepositoryAnalysisTextFile(item.path),
      )
      .map((item) => item.path),
  );
  let sourceFiles: ModuleSourceFile[] = [];
  let config: ModuleAliasConfig | undefined;
  activeAnalyses += 1;

  // Both response formats share the analysis, error handling, and cleanup.
  const analyze = async (
    reportProgress?: (stage: AnalysisProgressStage) => Promise<void>,
  ): Promise<{ status: 200; result: RepositoryAnalysisResult } | { status: number; error: string }> => {
    try {
      if (sourcePaths.size > 0) {
        ({ sourceFiles, config } = await fetchRepositoryArchive(
          repository,
          sourcePaths,
        ));
      }

      await reportProgress?.("archive");

      const project = new Project({
        useInMemoryFileSystem: true,
        skipLoadingLibFiles: true,
        compilerOptions: { allowJs: true },
      });
      const repositoryPaths = tree.items
        .filter((item) => item.type === "file")
        .map((item) => item.path);
      const moduleSources = sourceFiles.filter((file) =>
        SOURCE_EXTENSION.test(file.path),
      );
      const moduleRelationships = analyzeModuleRelationships(
        moduleSources,
        repositoryPaths,
        config,
        project,
      );
      const resourceRelationships = analyzeResourceRelationships(
        sourceFiles,
        repositoryPaths,
        project,
        createRepositoryReferenceResolver(new Set(repositoryPaths), config),
        relationshipKindForImport,
      );
      moduleRelationships.relationships = deduplicateRelationships([
        ...moduleRelationships.relationships,
        ...resourceRelationships,
      ]);
      await reportProgress?.("relationships");
      const sourceEvidence = analyzeFileSourceEvidence(moduleSources, project);
      const fileClassification = classifyRepositoryFiles(tree, sourceEvidence);
      const entryPoints = detectEntryPoints(
        tree,
        fileClassification,
        moduleRelationships,
      );
      const externalServices = detectExternalServices(
        moduleSources,
        moduleRelationships,
        project,
      );
      await reportProgress?.("details");
      return { status: 200, result: {
        ...moduleRelationships,
        fileClassification,
        entryPoints,
        externalServices,
      } };
    } catch (error) {
      const status =
        error instanceof RepositoryArchiveLimitError
          ? 413
          : error instanceof Error &&
              (error.name === "AbortError" ||
                ("code" in error && error.code === "ABORT_ERR"))
            ? 504
            : 502;
      if (status === 504) {
        console.warn("Arbor repository archive timeout", {
          repository: `${repository.owner}/${repository.name}`,
          error: error instanceof Error ? error.message : "Archive request aborted.",
        });
      }
      return { status, error: error instanceof Error ? error.message : "Module analysis failed." };
    } finally {
      for (const file of sourceFiles) file.content = "";
      sourceFiles.length = 0;
      if (config) config.content = "";
      activeAnalyses -= 1;
    }
  };

  if (!request.headers.get("Accept")?.includes("application/x-ndjson")) {
    const outcome = await analyze();
    return "result" in outcome
      ? Response.json(outcome.result)
      : Response.json({ error: outcome.error }, { status: outcome.status });
  }

  let connected = true;
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: RepositoryAnalysisEvent) => {
        if (connected) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        const outcome = await analyze(async (stage) => {
          send({ type: "progress", stage });
          // Allow queued progress to reach the browser before the next CPU stage.
          await new Promise<void>((resolve) => setImmediate(resolve));
        });
        send("result" in outcome
          ? { type: "result", result: outcome.result }
          : { type: "error", status: outcome.status, error: outcome.error });
      } catch (error) {
        if (connected) controller.error(error);
        connected = false;
      } finally {
        if (connected) controller.close();
      }
    },
    cancel() {
      // Analysis still finishes its bounded cleanup if the browser disconnects.
      connected = false;
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
