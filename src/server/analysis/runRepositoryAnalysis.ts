import { join } from "node:path";
import { Worker } from "node:worker_threads";
// Keep the worker's runtime dependency visible to Next.js file tracing.
import "ts-morph";
import type { RepositoryAnalysisInput } from "@/server/analysis/analyzeRepository";
import type { RepositoryAnalysisResult } from "@/types/repository";
import type { RepositoryAnalysisEvent } from "@/components/organisms/RepositoryInput/github/repositoryProgress";

export async function runRepositoryAnalysis(
  input: RepositoryAnalysisInput,
  signal: AbortSignal,
  progress: (stage: "relationships" | "details") => void,
): Promise<RepositoryAnalysisResult> {
  signal.throwIfAborted();
  // Use a runtime path: Turbopack must not rewrite the worker entry URL.
  const worker = new Worker(join(process.cwd(), "src/server/analysis/analyzeRepositoryWorker.mjs"), {
    workerData: input,
    execArgv: [],
    resourceLimits: { maxOldGenerationSizeMb: 256 },
  });
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = async (result?: RepositoryAnalysisResult, error?: unknown) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", abort);
      clearTimeout(timeout);
      // Do not release admission until the worker has actually stopped.
      try { await worker.terminate(); } catch { /* Already stopped. */ }
      if (error !== undefined) reject(error);
      else resolve(result!);
    };
    const abort = () => { void finish(undefined, signal.reason); };
    const timeout = setTimeout(() => {
      void finish(undefined, new DOMException("Analysis exceeded its 30 second CPU-stage deadline.", "TimeoutError"));
    }, 30_000);
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    worker.on("message", (message: RepositoryAnalysisEvent) => {
      if (settled) return;
      if (message.type === "result") void finish(message.result);
      else if (message.type === "error") void finish(undefined, new Error(message.error));
      else if (message.stage === "relationships" || message.stage === "details") {
        try { progress(message.stage); } catch (error) { void finish(undefined, error); }
      }
    });
    worker.on("error", (error) => { void finish(undefined, error); });
    worker.on("exit", () => {
      if (!settled) void finish(undefined, new Error("Analysis worker exited before returning a result."));
    });
  });
}
