import { posix } from "node:path";
import { Node, Project, ts } from "ts-morph";
import type {
  ModuleAliasConfig,
  ModuleAnalysisResult,
  ModuleSourceFile,
  ModuleSourceKind,
  RepositoryReferenceMode,
  RepositoryReferenceResolver,
} from "@/types/moduleRelationships";

// Extensionless imports can resolve code, styles, data, or common assets.
const RESOLVABLE_EXTENSIONS = [
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mts",
  ".cts",
  ".mjs",
  ".cjs",
  ".json",
  ".css", ".scss", ".sass", ".less", ".svg", ".png", ".jpg", ".jpeg",
  ".webp", ".avif", ".gif", ".ico", ".woff", ".woff2", ".ttf", ".otf",
];

const SOURCE_EXTENSION = /\.(?:[cm]?[jt]s|[jt]sx)$/i;

export function relationshipKindForImport(path: string): "import" | "stylesheet-import" | "asset-reference" {
  if (/\.(?:css|scss|sass|less)$/i.test(path)) return "stylesheet-import";
  return SOURCE_EXTENSION.test(path) ? "import" : "asset-reference";
}

interface Resolution {
  sourceKind: ModuleSourceKind;
  resolvedPath: string | null;
}

/**
 * Reads baseUrl and paths from the root tsconfig/jsconfig text.
 * TypeScript's parser accepts config-file JSON syntax, while the type checks
 * keep unexpected compilerOptions values out of path resolution.
 */
function readAliases(config?: ModuleAliasConfig) {
  if (!config) return { basePath: null, paths: {} as Record<string, string[]> };

  const parsed = ts.parseConfigFileTextToJson(config.path, config.content)
    .config as
    | { compilerOptions?: { baseUrl?: unknown; paths?: unknown } }
    | undefined;
  const options = parsed?.compilerOptions;
  const configDirectory = posix.dirname(config.path);
  const basePath =
    typeof options?.baseUrl === "string"
      ? posix.join(configDirectory, options.baseUrl)
      : null;
  const paths: Record<string, string[]> = {};

  if (options?.paths && typeof options.paths === "object") {
    for (const [alias, targets] of Object.entries(options.paths)) {
      if (Array.isArray(targets)) {
        paths[alias] = targets.filter(
          (target): target is string => typeof target === "string",
        );
      }
    }
  }

  return { basePath, configDirectory, paths };
}

/**
 * Returns the text captured by an alias wildcard, or null for a mismatch.
 * An exact alias returns an empty capture so both forms use the same resolver.
 */
function matchAlias(alias: string, specifier: string): string | null {
  const wildcard = alias.indexOf("*");
  if (wildcard === -1) return alias === specifier ? "" : null;

  const prefix = alias.slice(0, wildcard);
  const suffix = alias.slice(wildcard + 1);
  if (!specifier.startsWith(prefix) || !specifier.endsWith(suffix)) return null;
  return specifier.slice(prefix.length, specifier.length - suffix.length);
}

/**
 * Finds an import target among paths known to be in the Git tree.
 * POSIX paths match GitHub's slash-separated paths. Extension and index probes
 * cover common module imports; JavaScript suffixes also probe TypeScript source.
 * Exact files win, while multiple extension candidates remain unresolved.
 */
function resolveFilePaths(
  candidate: string,
  repositoryPaths: Set<string>,
  mode: RepositoryReferenceMode,
): string[] {
  const normalized = posix.normalize(candidate).replace(/^\.\//, "");
  if (normalized.startsWith("../") || normalized.startsWith("/")) return [];
  const extension = posix.extname(normalized);
  if (repositoryPaths.has(normalized)) return [normalized];
  const paths: string[] = [];

  if (mode === "stylesheet") {
    const suffixes = extension ? [""] : [".css", ".scss", ".sass", ".less"];
    for (const suffix of suffixes) {
      paths.push(`${normalized}${suffix}`);
      if (!extension || /\.(?:scss|sass)$/i.test(extension)) {
        paths.push(posix.join(posix.dirname(normalized), `_${posix.basename(normalized)}${suffix}`));
      }
      if (!extension) paths.push(`${normalized}/index${suffix}`, `${normalized}/_index${suffix}`);
    }
  } else if (mode === "module" && !extension) {
    paths.push(
      ...RESOLVABLE_EXTENSIONS.map((suffix) => `${normalized}${suffix}`),
    );
    paths.push(
      ...RESOLVABLE_EXTENSIONS.map((suffix) => `${normalized}/index${suffix}`),
    );
  } else if (mode === "module" && [".js", ".jsx", ".mjs", ".cjs"].includes(extension)) {
    const stem = normalized.slice(0, -extension.length);
    paths.push(
      ...[".ts", ".tsx", ".mts", ".cts"].map((suffix) => `${stem}${suffix}`),
    );
  }

  const matches = [...new Set(paths.filter((path) => repositoryPaths.has(path)))];
  return matches;
}

/**
 * Builds a resolver once per analysis so alias settings and the path Set can
 * be reused for every import and re-export in the repository.
 */
export function createRepositoryReferenceResolver(
  repositoryPaths: Set<string>,
  config?: ModuleAliasConfig,
): RepositoryReferenceResolver {
  const { basePath, configDirectory, paths } = readAliases(config);

  // Relative imports are internal even if their target is missing from the tree.
  return (filePath: string, reference: string, mode = "module"): Resolution => {
    if (!reference || reference.startsWith("#") || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(reference)) {
      return { sourceKind: "external", resolvedPath: null };
    }
    let specifier = reference.split(/[?#]/, 1)[0];
    try { specifier = decodeURIComponent(specifier); } catch { return { sourceKind: "internal", resolvedPath: null }; }
    if (!specifier || /[{}$\\\x00]/.test(specifier)) return { sourceKind: "internal", resolvedPath: null };
    const tildeImport = mode === "stylesheet" && specifier.startsWith("~");
    if (tildeImport) specifier = specifier.slice(1);
    if (specifier.startsWith("./") || specifier.startsWith("../")) {
      const matches = resolveFilePaths(posix.join(posix.dirname(filePath), specifier), repositoryPaths, mode);
      return {
        sourceKind: "internal",
        resolvedPath: matches.length === 1 ? matches[0] : null,
      };
    }

    const candidates: string[] = [];
    let internalAlias = false;

    if (specifier.startsWith("/")) {
      const root = /^(?:apps|packages)\/[^/]+\//.exec(filePath)?.[0] ?? "";
      candidates.push(`${root}public/${specifier.slice(1)}`, `${root}${specifier.slice(1)}`);
      internalAlias = true;
    }

    // Expand configured paths before trying the app's common @/ convention.
    for (const [alias, targets] of Object.entries(paths)) {
      const wildcard = matchAlias(alias, specifier);
      if (wildcard === null) continue;
      if (alias !== "*") internalAlias = true;

      for (const target of targets) {
        const substituted = target.replace("*", wildcard);
        candidates.push(
          posix.join(basePath ?? configDirectory ?? ".", substituted),
        );
      }
    }

    if (specifier.startsWith("@/")) {
      internalAlias = true;
      candidates.push(
        posix.join("src", specifier.slice(2)),
        specifier.slice(2),
      );
    }

    if (tildeImport && !internalAlias) return { sourceKind: "external", resolvedPath: null };

    if (!specifier.startsWith("/") && basePath) candidates.push(posix.join(basePath, specifier));
    if (mode !== "module" && !specifier.startsWith("/") && !internalAlias && !tildeImport) {
      candidates.push(posix.join(posix.dirname(filePath), specifier));
    }

    // Multiple matching aliases/extension probes are not a confirmed target.
    const matches = [...new Set(candidates.flatMap((candidate) => resolveFilePaths(candidate, repositoryPaths, mode)))];
    if (matches.length === 1) return { sourceKind: "internal", resolvedPath: matches[0] };

    return {
      sourceKind: internalAlias || mode !== "module" ? "internal" : "external",
      resolvedPath: null,
    };
  };
}

/**
 * Parses source text into imports, exports, and file-to-file relationships.
 * The in-memory ts-morph project parses syntax without writing repository
 * files to disk or loading library files. Resolution uses the complete tree
 * path list so links can point to files even when only selected text is parsed.
 * A caller may pass its project so another analyzer can inspect the same ASTs.
 */
export function analyzeModuleRelationships(
  sourceFiles: ModuleSourceFile[],
  repositoryFilePaths: string[],
  config?: ModuleAliasConfig,
  project = new Project({
    useInMemoryFileSystem: true,
    skipLoadingLibFiles: true,
    compilerOptions: { allowJs: true },
  }),
): ModuleAnalysisResult {
  const repositoryPaths = new Set(repositoryFilePaths);
  const resolve = createRepositoryReferenceResolver(repositoryPaths, config);
  const result: ModuleAnalysisResult = {
    imports: [],
    exports: [],
    relationships: [],
  };

  for (const file of sourceFiles) {
    if (!SOURCE_EXTENSION.test(file.path)) continue;
    const sourceFile = project.createSourceFile(
      `/repository/${file.path}`,
      file.content,
    );

    // Record import details even when a target cannot be resolved; only a
    // resolved internal path creates an edge in the relationship graph.
    for (const declaration of sourceFile.getImportDeclarations()) {
      const moduleSpecifier = declaration.getModuleSpecifierValue();
      const resolution = resolve(file.path, moduleSpecifier);
      result.imports.push({
        filePath: file.path,
        moduleSpecifier,
        ...resolution,
        isTypeOnly: declaration.isTypeOnly(),
        defaultImport: declaration.getDefaultImport()?.getText() ?? null,
        namespaceImport: declaration.getNamespaceImport()?.getText() ?? null,
        namedImports: declaration.getNamedImports().map((specifier) => ({
          name: specifier.getName(),
          localName: specifier.getAliasNode()?.getText() ?? specifier.getName(),
          isTypeOnly: specifier.isTypeOnly(),
        })),
      });

      if (resolution.resolvedPath && repositoryPaths.has(file.path)) {
        result.relationships.push({
          from: file.path,
          to: resolution.resolvedPath,
          kind: relationshipKindForImport(resolution.resolvedPath),
          moduleSpecifier,
        });
      }
    }

    // Export declarations may name local exports or forward names from a
    // different module. Only the latter can create a cross-file edge.
    for (const declaration of sourceFile.getExportDeclarations()) {
      const moduleSpecifier = declaration.getModuleSpecifierValue();
      const names = declaration.getNamedExports().map((specifier) => ({
        name: specifier.getAliasNode()?.getText() ?? specifier.getName(),
        importedName: specifier.getName(),
        isTypeOnly: declaration.isTypeOnly() || specifier.isTypeOnly(),
      }));

      if (!moduleSpecifier) {
        for (const { name } of names) {
          if (name === "default") {
            result.exports.push({
              filePath: file.path,
              kind: "default",
              name: "default",
            });
          } else {
            result.exports.push({ filePath: file.path, kind: "named", name });
          }
        }
        continue;
      }

      const resolution = resolve(file.path, moduleSpecifier);
      const namespaceName = declaration.getNamespaceExport()?.getName();
      // Preserve namespace, named, and export-all forms in one result shape.
      const exportedNames = namespaceName
        ? [
            {
              name: namespaceName,
              importedName: "*",
              isTypeOnly: declaration.isTypeOnly(),
            },
          ]
        : names.length > 0
          ? names
          : [
              {
                name: "*",
                importedName: "*",
                isTypeOnly: declaration.isTypeOnly(),
              },
            ];

      for (const exported of exportedNames) {
        result.exports.push({
          filePath: file.path,
          kind: "re-export",
          ...exported,
          moduleSpecifier,
          ...resolution,
        });
      }

      if (resolution.resolvedPath && repositoryPaths.has(file.path)) {
        result.relationships.push({
          from: file.path,
          to: resolution.resolvedPath,
          kind: "re-export",
          moduleSpecifier,
        });
      }
    }

    // `export default expression` is represented as an export assignment.
    for (const assignment of sourceFile.getExportAssignments()) {
      if (!assignment.isExportEquals()) {
        result.exports.push({
          filePath: file.path,
          kind: "default",
          name: "default",
        });
      }
    }

    // Declarations such as `export class` and `export const` are statements,
    // rather than export declarations, so collect their declared names here.
    for (const statement of sourceFile.getStatements()) {
      if (!Node.isExportable(statement) || !statement.isExported()) continue;

      if (statement.isDefaultExport()) {
        result.exports.push({
          filePath: file.path,
          kind: "default",
          name: "default",
        });
      } else if (Node.isVariableStatement(statement)) {
        for (const declaration of statement.getDeclarations()) {
          result.exports.push({
            filePath: file.path,
            kind: "named",
            name: declaration.getName(),
          });
        }
      } else if (
        Node.isClassDeclaration(statement) ||
        Node.isFunctionDeclaration(statement) ||
        Node.isInterfaceDeclaration(statement) ||
        Node.isTypeAliasDeclaration(statement) ||
        Node.isEnumDeclaration(statement) ||
        Node.isModuleDeclaration(statement)
      ) {
        const name = statement.getName();
        if (name)
          result.exports.push({ filePath: file.path, kind: "named", name });
      }
    }
  }

  const seen = new Set<string>();
  result.relationships = result.relationships.filter((relationship) => {
    const key = JSON.stringify([relationship.from, relationship.to, relationship.kind, relationship.moduleSpecifier]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return result;
}
