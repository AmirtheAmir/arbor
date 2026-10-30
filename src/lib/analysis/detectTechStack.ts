import type { PackageManifest, TechStack, Technology } from "@/types/repository";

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
