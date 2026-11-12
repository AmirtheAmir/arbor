import { Project } from "ts-morph";
import { analyzeModuleRelationships, createRepositoryReferenceResolver, relationshipKindForImport } from "@/components/organisms/RepositoryGraph/analysis/analyzeModuleRelationships";
import { analyzeResourceRelationships, deduplicateRelationships } from "@/components/organisms/RepositoryGraph/analysis/analyzeResourceRelationships";
import { analyzeFileSourceEvidence } from "@/components/organisms/RepositoryGraph/analysis/analyzeFileSourceEvidence";
import { classifyRepositoryFiles } from "@/components/organisms/RepositoryGraph/analysis/classifyRepositoryFiles";
import { detectEntryPoints } from "@/components/organisms/RepositoryDetail/analysis/detectEntryPoints";
import { detectExternalServices } from "@/components/organisms/RepositoryDetail/analysis/detectExternalServices";
import type { ModuleAliasConfig, ModuleSourceFile } from "@/types/moduleRelationships";
import type { RepositoryAnalysisResult, RepositoryTree } from "@/types/repository";

export interface RepositoryAnalysisInput {
  tree: RepositoryTree;
  sourceFiles: ModuleSourceFile[];
  config?: ModuleAliasConfig;
}

/** Existing analysis pipeline, isolated so a disconnected request can stop it. */
export function analyzeRepository(
  { tree, sourceFiles, config }: RepositoryAnalysisInput,
  progress: (stage: "relationships" | "details") => void,
): RepositoryAnalysisResult {
  const project = new Project({ useInMemoryFileSystem: true, skipLoadingLibFiles: true, compilerOptions: { allowJs: true } });
  const repositoryPaths = tree.items.filter((item) => item.type === "file").map((item) => item.path);
  const moduleSources = sourceFiles.filter((file) => /\.(?:[cm]?[jt]s|[jt]sx)$/i.test(file.path));
  const moduleRelationships = analyzeModuleRelationships(moduleSources, repositoryPaths, config, project);
  const resourceRelationships = analyzeResourceRelationships(sourceFiles, repositoryPaths, project,
    createRepositoryReferenceResolver(new Set(repositoryPaths), config), relationshipKindForImport);
  moduleRelationships.relationships = deduplicateRelationships([...moduleRelationships.relationships, ...resourceRelationships]);
  progress("relationships");
  const sourceEvidence = analyzeFileSourceEvidence(moduleSources, project);
  const fileClassification = classifyRepositoryFiles(tree, sourceEvidence);
  const entryPoints = detectEntryPoints(tree, fileClassification, moduleRelationships);
  const externalServices = detectExternalServices(moduleSources, moduleRelationships, project);
  progress("details");
  return { ...moduleRelationships, fileClassification, entryPoints, externalServices };
}
