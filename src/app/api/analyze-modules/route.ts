import { isRepositoryAnalysisTextFile } from "@/components/organisms/RepositoryGraph/analysis/analyzeResourceRelationships";
import { RepositoryArchiveLimitError } from "@/components/organisms/RepositoryInput/github/extractRepositoryArchive";
import { fetchRepositoryArchive } from "@/components/organisms/RepositoryInput/github/fetchRepositoryArchive";
import { analysisClientIp, createAnalysisAdmission } from "@/server/analysis/analysisAdmission";
import { AnalysisRequestError, readAnalysisRequest } from "@/server/analysis/readAnalysisRequest";
import { MAX_ANALYSIS_SOURCE_FILES, MAX_REPOSITORY_TREE_ENTRIES } from "@/lib/repositoryLimits";
import { runRepositoryAnalysis } from "@/server/analysis/runRepositoryAnalysis";
import type { ModuleAliasConfig, ModuleSourceFile } from "@/types/moduleRelationships";
import type { RepositoryAnalysisResult, RepositoryTree, RepositoryTreeItem } from "@/types/repository";
import type { AnalysisProgressStage, RepositoryAnalysisEvent } from "@/components/organisms/RepositoryInput/github/repositoryProgress";

export const maxDuration = 180;
const admit = createAnalysisAdmission();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
  const ip = analysisClientIp(request.headers);
  if (!ip) return Response.json({ error: "A valid client IP is required." }, { status: 400 });
  const release = admit(ip);
  if (release instanceof Response) return release;

  const cancellation = new AbortController();
  const signal = AbortSignal.any([request.signal, cancellation.signal]);
  const deadline = setTimeout(() => cancellation.abort(
    new DOMException("Analysis request exceeded its deadline.", "TimeoutError"),
  ), 180_000);
  let handedOff = false;
  const cleanup = () => { clearTimeout(deadline); release(); };

  try {
    const body = await readAnalysisRequest(request,
      AbortSignal.any([signal, AbortSignal.timeout(10_000)]));
    // This limit counts the entire tree: directories, assets and non-source files.
    if (isRecord(body) && isRecord(body.tree) && Array.isArray(body.tree.items) &&
        body.tree.items.length > MAX_REPOSITORY_TREE_ENTRIES) {
      throw new AnalysisRequestError("Repository exceeds the 10,000 tree-entry limit.", 413);
    }
    if (
      !isRecord(body) || !isRecord(body.repository) ||
      typeof body.repository.owner !== "string" ||
      typeof body.repository.name !== "string" ||
      typeof body.repository.defaultBranch !== "string" ||
      !isRecord(body.tree) || typeof body.tree.sha !== "string" ||
      !Array.isArray(body.tree.items) || !body.tree.items.every(isTreeItem)
    ) {
      throw new AnalysisRequestError("Invalid repository or file tree.", 400);
    }

    const repository = {
      owner: body.repository.owner,
      name: body.repository.name,
      defaultBranch: body.repository.defaultBranch,
    };
    const tree = body.tree as unknown as RepositoryTree;
    const sourcePaths = new Set(tree.items
      .filter((item) => item.type === "file" && isRepositoryAnalysisTextFile(item.path))
      .map((item) => item.path));
    if (sourcePaths.size > MAX_ANALYSIS_SOURCE_FILES) {
      throw new AnalysisRequestError("Repository exceeds the source-file count limit.", 413);
    }

    const analyze = async (
      reportProgress: (stage: AnalysisProgressStage) => void = () => {},
    ): Promise<{ result: RepositoryAnalysisResult } | { status: number; error: string }> => {
      let sourceFiles: ModuleSourceFile[] = [];
      let config: ModuleAliasConfig | undefined;
      try {
        signal.throwIfAborted();
        if (sourcePaths.size > 0) {
          ({ sourceFiles, config } = await fetchRepositoryArchive(repository, sourcePaths, signal));
        }
        signal.throwIfAborted();
        reportProgress("archive");
        const result = await runRepositoryAnalysis({ tree, sourceFiles, config }, signal, reportProgress);
        return { result };
      } catch (error) {
        const status = signal.aborted
          ? (signal.reason?.name === "TimeoutError" ? 504 : 499)
          : error instanceof RepositoryArchiveLimitError ? 413
          : error instanceof Error && ["AbortError", "TimeoutError"].includes(error.name) ? 504 : 502;
        return { status, error: error instanceof Error ? error.message : "Module analysis failed." };
      } finally {
        for (const file of sourceFiles) file.content = "";
        sourceFiles.length = 0;
        if (config) config.content = "";
        cleanup();
      }
    };

    if (!request.headers.get("Accept")?.includes("application/x-ndjson")) {
      const outcome = await analyze();
      return "result" in outcome ? Response.json(outcome.result)
        : Response.json({ error: outcome.error }, { status: outcome.status });
    }

    let connected = true;
    let finished: Promise<void> | undefined;
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const onAbort = () => {
          if (connected) { connected = false; controller.error(signal.reason); }
        };
        signal.addEventListener("abort", onAbort, { once: true });
        const send = (event: RepositoryAnalysisEvent) => {
          if (connected && !signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        };
        finished = (async () => {
          try {
            const outcome = await analyze((stage) => send({ type: "progress", stage }));
            send("result" in outcome ? { type: "result", result: outcome.result }
              : { type: "error", status: outcome.status, error: outcome.error });
          } catch (error) {
            if (connected) controller.error(error);
            connected = false;
          } finally {
            signal.removeEventListener("abort", onAbort);
            if (connected) controller.close();
          }
        })();
      },
      cancel() {
        connected = false;
        cancellation.abort(new DOMException("Analysis request was abandoned.", "AbortError"));
        return finished;
      },
    });
    handedOff = true;
    return new Response(stream, { headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    } });
  } catch (error) {
    const status = error instanceof AnalysisRequestError ? error.status
      : signal.aborted ? (signal.reason?.name === "TimeoutError" ? 504 : 499)
      : error instanceof Error && error.name === "TimeoutError" ? 408 : 400;
    return Response.json({ error: error instanceof Error ? error.message : "Invalid analysis request." }, { status });
  } finally {
    if (!handedOff) cleanup();
  }
}
