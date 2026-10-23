import path from "node:path";
import { analyzeImports } from "@/lib/analysis/imports";
import { fetchRepositorySource } from "@/lib/github/files";
import type { RepositoryFile } from "@/types/repository-entry";

export type ImportRelationship = {
  source: string;
  target: string;
  specifier: string;
};

const sourceFilePattern = /\.(?:js|jsx|mjs|cjs|ts|tsx|mts|cts)$/i;
const extensions = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];

function resolveTarget(source: string, specifier: string, paths: Set<string>) {
  if (!specifier.startsWith(".")) return specifier;

  const base = path.posix.normalize(path.posix.join(path.posix.dirname(source), specifier));
  const candidates = [base, ...extensions.map((extension) => base + extension),
    ...extensions.map((extension) => path.posix.join(base, `index${extension}`))];

  // TypeScript source may be imported with its emitted JavaScript extension.
  if (/\.m?js$|\.cjs$/i.test(base)) {
    const stem = base.replace(/\.m?js$|\.cjs$/i, "");
    candidates.push(...extensions.map((extension) => stem + extension));
  }

  return candidates.find((candidate) => paths.has(candidate)) ?? base;
}

// Read every JavaScript/TypeScript file in the tree and collect its imports.
export async function analyzeRepository(
  owner: string,
  repo: string,
  branch: string,
  files: RepositoryFile[],
): Promise<ImportRelationship[]> {
  const sourceFiles = files.filter((file) => file.type === "file" && sourceFilePattern.test(file.path));
  const paths = new Set(files.filter((file) => file.type === "file").map((file) => file.path));
  const results: ImportRelationship[][] = new Array(sourceFiles.length);
  let nextIndex = 0;

  // Keep remote requests bounded while retaining the tree's original order.
  await Promise.all(Array.from({ length: Math.min(8, sourceFiles.length) }, async () => {
    while (nextIndex < sourceFiles.length) {
      const index = nextIndex++;
      const source = sourceFiles[index].path;
      const contents = await fetchRepositorySource(owner, repo, branch, source);
      results[index] = analyzeImports(source, contents).map((specifier) => ({
        source,
        target: resolveTarget(source, specifier, paths),
        specifier,
      }));
    }
  }));

  return results.flat();
}
