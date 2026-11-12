import type {
  PackageManifest,
  TechStack,
  Technology,
} from "@/types/repository";
import { technologyRegistry } from "@/components/organisms/RepositoryDetail/analysis/technologyRegistry";

/**
 * Detects technologies exclusively from the root package.json dependencies.
 * Registry order fixes technology and package ordering regardless of manifest
 * key order. Related packages share one entry; no transitive dependencies,
 * framework prerequisites, or database providers are inferred.
 */
export function detectTechStack(manifest: PackageManifest): TechStack {
  const runtimePackages = new Set(Object.keys(manifest.dependencies ?? {}));
  const developmentPackages = new Set(Object.keys(manifest.devDependencies ?? {}));
  const dependencyNames = new Set([...runtimePackages, ...developmentPackages]);

  return {
    technologies: technologyRegistry.flatMap<Technology>((entry) => {
      const packages = entry.packages.filter((packageName) => dependencyNames.has(packageName));
      if (packages.length === 0) return [];

      const hasRuntime = packages.some((packageName) => runtimePackages.has(packageName));
      const hasDevelopment = packages.some((packageName) => developmentPackages.has(packageName));

      return [{
        name: entry.name,
        category: entry.category,
        packages,
        dependencyType: hasRuntime && hasDevelopment ? "both" : hasRuntime ? "runtime" : "development",
        confidence: "direct",
      }];
    }),
    dependencyCount: dependencyNames.size,
  };
}
