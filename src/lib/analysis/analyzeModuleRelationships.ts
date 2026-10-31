import { posix } from "node:path";
import { Node, Project, ts } from "ts-morph";
import type {
  ModuleAliasConfig,
  ModuleAnalysisResult,
  ModuleSourceFile,
  ModuleSourceKind,
} from "@/types/moduleRelationships";

const RESOLVABLE_EXTENSIONS = [
  ".ts", ".tsx", ".js", ".jsx", ".mts", ".cts", ".mjs", ".cjs",
  ".json",
];

interface Resolution {
  sourceKind: ModuleSourceKind;
  resolvedPath: string | null;
}

function readAliases(config?: ModuleAliasConfig) {
  if (!config) return { basePath: null, paths: {} as Record<string, string[]> };

  const parsed = ts.parseConfigFileTextToJson(config.path, config.content).config as
    | { compilerOptions?: { baseUrl?: unknown; paths?: unknown } }
    | undefined;
  const options = parsed?.compilerOptions;
  const configDirectory = posix.dirname(config.path);
  const basePath = typeof options?.baseUrl === "string"
    ? posix.join(configDirectory, options.baseUrl)
    : null;
  const paths: Record<string, string[]> = {};

  if (options?.paths && typeof options.paths === "object") {
    for (const [alias, targets] of Object.entries(options.paths)) {
      if (Array.isArray(targets)) {
        paths[alias] = targets.filter((target): target is string => typeof target === "string");
      }
    }
  }

  return { basePath, configDirectory, paths };
}

function matchAlias(alias: string, specifier: string): string | null {
  const wildcard = alias.indexOf("*");
  if (wildcard === -1) return alias === specifier ? "" : null;

  const prefix = alias.slice(0, wildcard);
  const suffix = alias.slice(wildcard + 1);
  if (!specifier.startsWith(prefix) || !specifier.endsWith(suffix)) return null;
  return specifier.slice(prefix.length, specifier.length - suffix.length);
}

function resolveFilePath(candidate: string, repositoryPaths: Set<string>): string | null {
  const normalized = posix.normalize(candidate).replace(/^\.\//, "");
  const extension = posix.extname(normalized);
  const paths = [normalized];

  if (!extension) {
    paths.push(...RESOLVABLE_EXTENSIONS.map((suffix) => `${normalized}${suffix}`));
    paths.push(...RESOLVABLE_EXTENSIONS.map((suffix) => `${normalized}/index${suffix}`));
  } else if ([".js", ".jsx", ".mjs", ".cjs"].includes(extension)) {
    const stem = normalized.slice(0, -extension.length);
    paths.push(...[".ts", ".tsx", ".mts", ".cts"].map((suffix) => `${stem}${suffix}`));
  }

  return paths.find((path) => repositoryPaths.has(path)) ?? null;
}

function createResolver(repositoryPaths: Set<string>, config?: ModuleAliasConfig) {
  const { basePath, configDirectory, paths } = readAliases(config);

  return (filePath: string, specifier: string): Resolution => {
    if (specifier.startsWith("./") || specifier.startsWith("../")) {
      return {
        sourceKind: "internal",
        resolvedPath: resolveFilePath(posix.join(posix.dirname(filePath), specifier), repositoryPaths),
      };
    }

    const candidates: string[] = [];
    let internalAlias = false;

    for (const [alias, targets] of Object.entries(paths)) {
      const wildcard = matchAlias(alias, specifier);
      if (wildcard === null) continue;
      if (alias !== "*") internalAlias = true;

      for (const target of targets) {
        const substituted = target.replace("*", wildcard);
        candidates.push(posix.join(basePath ?? configDirectory ?? ".", substituted));
      }
    }

    if (specifier.startsWith("@/")) {
      internalAlias = true;
      candidates.push(posix.join("src", specifier.slice(2)), specifier.slice(2));
    }

    if (basePath) candidates.push(posix.join(basePath, specifier));

    for (const candidate of candidates) {
      const resolvedPath = resolveFilePath(candidate, repositoryPaths);
      if (resolvedPath) return { sourceKind: "internal", resolvedPath };
    }

    return { sourceKind: internalAlias ? "internal" : "external", resolvedPath: null };
  };
}

export function analyzeModuleRelationships(
  sourceFiles: ModuleSourceFile[],
  repositoryFilePaths: string[],
  config?: ModuleAliasConfig,
): ModuleAnalysisResult {
  const project = new Project({ useInMemoryFileSystem: true, skipLoadingLibFiles: true });
  const resolve = createResolver(new Set(repositoryFilePaths), config);
  const result: ModuleAnalysisResult = { imports: [], exports: [], relationships: [] };

  for (const file of sourceFiles) {
    const sourceFile = project.createSourceFile(`/repository/${file.path}`, file.content);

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

      if (resolution.resolvedPath) {
        result.relationships.push({
          from: file.path,
          to: resolution.resolvedPath,
          kind: "import",
          moduleSpecifier,
        });
      }
    }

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
            result.exports.push({ filePath: file.path, kind: "default", name: "default" });
          } else {
            result.exports.push({ filePath: file.path, kind: "named", name });
          }
        }
        continue;
      }

      const resolution = resolve(file.path, moduleSpecifier);
      const namespaceName = declaration.getNamespaceExport()?.getName();
      const exportedNames = namespaceName
        ? [{ name: namespaceName, importedName: "*", isTypeOnly: declaration.isTypeOnly() }]
        : names.length > 0
          ? names
          : [{ name: "*", importedName: "*", isTypeOnly: declaration.isTypeOnly() }];

      for (const exported of exportedNames) {
        result.exports.push({
          filePath: file.path,
          kind: "re-export",
          ...exported,
          moduleSpecifier,
          ...resolution,
        });
      }

      if (resolution.resolvedPath) {
        result.relationships.push({
          from: file.path,
          to: resolution.resolvedPath,
          kind: "re-export",
          moduleSpecifier,
        });
      }
    }

    for (const assignment of sourceFile.getExportAssignments()) {
      if (!assignment.isExportEquals()) {
        result.exports.push({ filePath: file.path, kind: "default", name: "default" });
      }
    }

    for (const statement of sourceFile.getStatements()) {
      if (!Node.isExportable(statement) || !statement.isExported()) continue;

      if (statement.isDefaultExport()) {
        result.exports.push({ filePath: file.path, kind: "default", name: "default" });
      } else if (Node.isVariableStatement(statement)) {
        for (const declaration of statement.getDeclarations()) {
          result.exports.push({ filePath: file.path, kind: "named", name: declaration.getName() });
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
        if (name) result.exports.push({ filePath: file.path, kind: "named", name });
      }
    }
  }

  return result;
}
