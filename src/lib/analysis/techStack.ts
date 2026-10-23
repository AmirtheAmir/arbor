import type { PackageDependencies } from "@/lib/github/files";
import type { RepositoryFile } from "@/types/repository-entry";

export type DetectedTechnology = {
  name: "React" | "Next.js" | "TypeScript" | "Vite" | "Tailwind CSS" | "Supabase";
  evidence: string[];
};

// Check file names and package.json dependencies for known technologies.
export function detectTechStack(files: RepositoryFile[], packageJson: PackageDependencies | null) {
  const paths = files.filter((file) => file.type === "file").map((file) => file.path);
  // Include normal, development, peer, and optional dependencies.
  const dependencies = new Set([
    ...Object.keys(packageJson?.dependencies ?? {}),
    ...Object.keys(packageJson?.devDependencies ?? {}),
    ...Object.keys(packageJson?.peerDependencies ?? {}),
    ...Object.keys(packageJson?.optionalDependencies ?? {}),
  ]);
  const technologies: DetectedTechnology[] = [];

  // Add a technology only when a file or dependency points to it.
  function add(name: DetectedTechnology["name"], packages: string[], filePattern?: RegExp) {
    const evidence = packages.filter((dependency) => dependencies.has(dependency)).map((dependency) => `package.json: ${dependency}`);
    const matchingFile = filePattern && paths.find((path) => filePattern.test(path));
    if (matchingFile) evidence.push(`file: ${matchingFile}`);
    if (evidence.length > 0) technologies.push({ name, evidence });
  }

  add("React", ["react"]);
  add("Next.js", ["next"], /(^|\/)next\.config\.(js|mjs|cjs|ts|mts)$/i);
  add("TypeScript", ["typescript"], /(^|\/)tsconfig(?:\.[^/]+)?\.json$/i);
  add("Vite", ["vite"], /(^|\/)vite\.config\.(js|mjs|cjs|ts|mts)$/i);
  add("Tailwind CSS", ["tailwindcss"], /(^|\/)tailwind\.config\.(js|mjs|cjs|ts|mts)$/i);

  // Any official Supabase package is a useful dependency clue.
  const supabasePackages = [...dependencies].filter((dependency) => dependency.startsWith("@supabase/"));
  add("Supabase", supabasePackages, /(^|\/)supabase\/config\.toml$/i);

  return technologies;
}
