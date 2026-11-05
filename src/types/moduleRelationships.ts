export type ModuleSourceKind = "internal" | "external";

export interface ModuleSourceFile {
  path: string;
  content: string;
}

export interface ModuleAliasConfig {
  path: string;
  content: string;
}

export interface ModuleImport {
  filePath: string;
  moduleSpecifier: string;
  sourceKind: ModuleSourceKind;
  resolvedPath: string | null;
  isTypeOnly: boolean;
  defaultImport: string | null;
  namespaceImport: string | null;
  namedImports: {
    name: string;
    localName: string;
    isTypeOnly: boolean;
  }[];
}

export type ModuleExport =
  | { filePath: string; kind: "named"; name: string }
  | { filePath: string; kind: "default"; name: "default" }
  | {
      filePath: string;
      kind: "re-export";
      name: string;
      importedName: string;
      moduleSpecifier: string;
      sourceKind: ModuleSourceKind;
      resolvedPath: string | null;
      isTypeOnly: boolean;
    };

export interface ModuleRelationship {
  from: string;
  to: string;
  kind: "import" | "re-export" | "stylesheet-import" | "asset-reference";
  /** Original module specifier, URL, or resource attribute value. */
  moduleSpecifier: string;
}

export type RepositoryReferenceMode = "module" | "stylesheet" | "resource";

export type RepositoryReferenceResolver = (
  filePath: string,
  reference: string,
  mode?: RepositoryReferenceMode,
) => { sourceKind: ModuleSourceKind; resolvedPath: string | null };

export interface ModuleAnalysisResult {
  imports: ModuleImport[];
  exports: ModuleExport[];
  relationships: ModuleRelationship[];
}
