import assert from "node:assert/strict";
import test from "node:test";
import { detectTechStack } from "../src/components/organisms/RepositoryDetail/analysis/detectTechStack.ts";

test("detects supported technologies in both dependency groups", () => {
  assert.deepEqual(
    detectTechStack({
      dependencies: {
        react: "^19",
        next: "^16",
        vue: "^3",
        "@angular/core": "^20",
        svelte: "^5",
      },
      devDependencies: {
        typescript: "^5",
        tailwindcss: "^4",
        vite: "^7",
        react: "^19",
      },
    }),
    {
      technologies: [
        "Next.js",
        "React",
        "Vue",
        "Angular",
        "Svelte",
        "TypeScript",
        "Tailwind CSS",
        "Vite",
      ],
      dependencyCount: 8,
    },
  );
});

test("returns an empty stack for a package with no dependencies", () => {
  assert.deepEqual(detectTechStack({}), {
    technologies: [],
    dependencyCount: 0,
  });
});
