import type { RepositoryAnalysisResult } from "@/types/repository";

export const REPOSITORY_PROGRESS = {
  repository: 5,
  tree: 15,
  techStack: 20,
  archive: 65,
  relationships: 85,
  details: 95,
  graph: 100,
} as const;

export type RepositoryProgressStage = keyof typeof REPOSITORY_PROGRESS;
export type AnalysisProgressStage = "archive" | "relationships" | "details";
export type RepositoryAnalysisEvent =
  | { type: "progress"; stage: AnalysisProgressStage }
  | { type: "result"; result: RepositoryAnalysisResult }
  | { type: "error"; status: number; error: string };

/** Decode records independently of how the network splits UTF-8 or JSON lines. */
export async function readRepositoryAnalysis(
  response: Response,
  onProgress?: (stage: AnalysisProgressStage) => void,
): Promise<RepositoryAnalysisResult> {
  if (!response.ok) throw new Error(`Repository analysis failed (${response.status}).`);
  if (!response.headers.get("Content-Type")?.includes("application/x-ndjson")) {
    return response.json() as Promise<RepositoryAnalysisResult>;
  }
  if (!response.body) throw new Error("Repository analysis stream is missing.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let result: RepositoryAnalysisResult | undefined;
  const consume = (line: string) => {
    if (!line.trim()) return;
    const event = JSON.parse(line) as RepositoryAnalysisEvent;
    if (event.type === "error") throw new Error(event.error);
    if (event.type === "result") {
      result = event.result;
    } else if (event.type === "progress" &&
      ["archive", "relationships", "details"].includes(event.stage)) {
      onProgress?.(event.stage);
    } else {
      throw new Error("Invalid repository analysis event.");
    }
  };
  try {
    while (true) {
      const { value, done } = await reader.read();
      pending += decoder.decode(value, { stream: !done });
      let newline: number;
      while ((newline = pending.indexOf("\n")) !== -1) {
        consume(pending.slice(0, newline));
        pending = pending.slice(newline + 1);
      }
      if (done) break;
    }
    consume(pending);
    if (!result) throw new Error("Repository analysis ended without a result.");
    return result;
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}
