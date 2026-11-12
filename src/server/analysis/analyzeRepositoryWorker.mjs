import { registerHooks } from "node:module";
import { parentPort, workerData } from "node:worker_threads";

// Node 24 strips the shipped TypeScript. Resolve only Arbor's own source alias;
// repository content remains data and is never imported or executed.
registerHooks({ resolve(specifier, context, next) {
  return next(specifier.startsWith("@/")
    ? new URL(`../../${specifier.slice(2)}.ts`, import.meta.url).href
    : specifier, context);
} });

try {
  const { analyzeRepository } = await import("./analyzeRepository.ts");
  const result = analyzeRepository(workerData, (stage) => parentPort.postMessage({ type: "progress", stage }));
  parentPort.postMessage({ type: "result", result });
} catch {
  parentPort.postMessage({ type: "error", error: "Repository analysis failed." });
} finally {
  parentPort.close();
}
