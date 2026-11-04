import type {
  PackageManifest,
  TechStack,
  Technology,
} from "@/types/repository";

// Only packages in this mapping are displayed as recognized technologies.
const technologyPackages: ReadonlyArray<[Technology, string]> = [
  ["Next.js", "next"],
  ["React", "react"],
  ["Vue", "vue"],
  ["Angular", "@angular/core"],
  ["Svelte", "svelte"],
  ["TypeScript", "typescript"],
  ["Tailwind CSS", "tailwindcss"],
  ["Vite", "vite"],
];

/**
 * Infers the displayed stack from a root package.json manifest.
 * Runtime and development dependencies share one Set so each package counts
 * once, while the mapping keeps technology names and their display order fixed.
 */
export function detectTechStack(manifest: PackageManifest): TechStack {
  const dependencyNames = new Set([
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.devDependencies ?? {}),
  ]);

  return {
    technologies: technologyPackages
      .filter(([, packageName]) => dependencyNames.has(packageName))
      .map(([technology]) => technology),
    dependencyCount: dependencyNames.size,
  };
}
