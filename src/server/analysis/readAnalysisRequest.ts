import { MAX_ANALYSIS_BODY_BYTES } from "@/lib/repositoryLimits";

export class AnalysisRequestError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** Count actual bytes, including chunked uploads, before decoding or parsing. */
export async function readAnalysisRequest(request: Request, signal: AbortSignal): Promise<unknown> {
  const length = Number(request.headers.get("content-length"));
  if (length > MAX_ANALYSIS_BODY_BYTES) {
    void request.body?.cancel().catch(() => {});
    throw new AnalysisRequestError("Analysis request exceeds the 2 MiB JSON limit.", 413);
  }
  if (!request.body) throw new AnalysisRequestError("Invalid JSON request body.", 400);
  const reader = request.body.getReader();
  // A fixed buffer also bounds overhead from arbitrarily small upload chunks.
  const body = new Uint8Array(MAX_ANALYSIS_BODY_BYTES);
  let bytes = 0;
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    signal.throwIfAborted();
    while (true) {
      const { value, done } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      if (bytes + value.byteLength > MAX_ANALYSIS_BODY_BYTES) {
        cancel();
        throw new AnalysisRequestError("Analysis request exceeds the 2 MiB JSON limit.", 413);
      }
      body.set(value, bytes);
      bytes += value.byteLength;
    }
    try {
      return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body.subarray(0, bytes)));
    } catch {
      throw new AnalysisRequestError("Invalid JSON request body.", 400);
    }
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}
