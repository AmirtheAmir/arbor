import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import { technologyRegistry } from "../src/components/organisms/RepositoryDetail/analysis/technologyRegistry.ts";

const hook = registerHooks({ resolve(specifier, context, next) {
  return next(specifier.startsWith("@/")
    ? new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href : specifier, context);
} });
const { detectTechStack } = await import("../src/components/organisms/RepositoryDetail/analysis/detectTechStack.ts");
hook.deregister();

test("detects supported technologies in both dependency groups", () => {
  const stack = detectTechStack({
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
  });
  assert.deepEqual(
    { technologies: stack.technologies.map(({ name }) => name), dependencyCount: stack.dependencyCount },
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

test("reports all nine example technologies with direct package evidence", () => {
  const stack = detectTechStack({
    dependencies: {
      next: "15.0.0", react: "19.0.0", zustand: "5.0.0",
      "@prisma/client": "6.0.0", gsap: "3.0.0", axios: "1.0.0",
    },
    devDependencies: { typescript: "5.0.0", tailwindcss: "4.0.0", vitest: "3.0.0" },
  });

  assert.deepEqual(stack, {
    technologies: [
      { name: "Next.js", category: "Frameworks", packages: ["next"], dependencyType: "runtime", confidence: "direct" },
      { name: "React", category: "UI Libraries", packages: ["react"], dependencyType: "runtime", confidence: "direct" },
      { name: "TypeScript", category: "Programming Languages", packages: ["typescript"], dependencyType: "development", confidence: "direct" },
      { name: "Tailwind CSS", category: "Styling & CSS", packages: ["tailwindcss"], dependencyType: "development", confidence: "direct" },
      { name: "Prisma", category: "ORMs & Query Builders", packages: ["@prisma/client"], dependencyType: "runtime", confidence: "direct" },
      { name: "Zustand", category: "State Management", packages: ["zustand"], dependencyType: "runtime", confidence: "direct" },
      { name: "Axios", category: "Data Fetching & API Clients", packages: ["axios"], dependencyType: "runtime", confidence: "direct" },
      { name: "Vitest", category: "Testing & Quality Assurance", packages: ["vitest"], dependencyType: "development", confidence: "direct" },
      { name: "GSAP", category: "Animation & Graphics", packages: ["gsap"], dependencyType: "runtime", confidence: "direct" },
    ],
    dependencyCount: 9,
  });
});

test("deduplicates package aliases and aggregates evidence across dependency groups", () => {
  assert.deepEqual(detectTechStack({
    dependencies: { "react-dom": "19", react: "19", "@prisma/client": "6", gsap: "3" },
    devDependencies: { react: "19", prisma: "6", "@gsap/react": "2", "local-tool": "file:../tool" },
  }), {
    technologies: [
      { name: "React", category: "UI Libraries", packages: ["react", "react-dom"], dependencyType: "both", confidence: "direct" },
      { name: "Prisma", category: "ORMs & Query Builders", packages: ["@prisma/client", "prisma"], dependencyType: "both", confidence: "direct" },
      { name: "GSAP", category: "Animation & Graphics", packages: ["gsap", "@gsap/react"], dependencyType: "both", confidence: "direct" },
    ],
    dependencyCount: 7,
  });
});

test("detects secondary packages independently without reporting uninstalled aliases", () => {
  assert.deepEqual(detectTechStack({ devDependencies: { prisma: "6", "@gsap/react": "2", "@stripe/react-stripe-js": "3" } }), {
    technologies: [
      { name: "Prisma", category: "ORMs & Query Builders", packages: ["prisma"], dependencyType: "development", confidence: "direct" },
      { name: "Stripe", category: "Payments", packages: ["@stripe/react-stripe-js"], dependencyType: "development", confidence: "direct" },
      { name: "GSAP", category: "Animation & Graphics", packages: ["@gsap/react"], dependencyType: "development", confidence: "direct" },
    ],
    dependencyCount: 3,
  });
});

test("recognizes representative packages across every requested category", () => {
  const examples = [
    ["nuxt", "Nuxt", "Frameworks"],
    ["rescript", "ReScript", "Programming Languages"],
    ["@radix-ui/react-dialog", "Radix UI", "UI Libraries"],
    ["@emotion/react", "Emotion", "Styling & CSS"],
    ["pg", "PostgreSQL", "Databases & Database Drivers"],
    ["drizzle-orm", "Drizzle", "ORMs & Query Builders"],
    ["express", "Express", "Backend Frameworks"],
    ["next-auth", "Auth.js", "Authentication & Authorization"],
    ["@reduxjs/toolkit", "Redux", "State Management"],
    ["@tanstack/vue-query", "TanStack Query", "Data Fetching & API Clients"],
    ["@playwright/test", "Playwright", "Testing & Quality Assurance"],
    ["webpack", "Webpack", "Build Tools & Bundlers"],
    ["@pulumi/pulumi", "Pulumi", "Infrastructure & Deployment"],
    ["@aws-sdk/client-s3", "AWS SDK", "Cloud Services & SDKs"],
    ["@sentry/nextjs", "Sentry", "Analytics & Monitoring"],
    ["stripe", "Stripe", "Payments"],
    ["@sanity/client", "Sanity", "Content Management Systems"],
    ["framer-motion", "Motion", "Animation & Graphics"],
    ["husky", "Husky", "Developer Tools"],
    ["zod", "Zod", "Other recognized technologies"],
  ];
  const stack = detectTechStack({ dependencies: Object.fromEntries(examples.map(([pkg]) => [pkg, "*"])) });
  assert.equal(stack.technologies.length, examples.length);
  assert.equal(stack.dependencyCount, examples.length);
  assert.equal(new Set(stack.technologies.map(({ category }) => category)).size, 20);
  for (const [pkg, name, category] of examples) {
    assert.deepEqual(stack.technologies.find((technology) => technology.name === name), {
      name, category, packages: [pkg], dependencyType: "runtime", confidence: "direct",
    });
  }
});

test("keeps technology and package ordering stable without mutating the manifest", () => {
  const dependencies = { "@stripe/stripe-js": "3", "react-dom": "19", stripe: "17", react: "19", "@aws-sdk/client-s3": "3", "aws-sdk": "2" };
  const devDependencies = { "@prisma/client": "6", prisma: "6" };
  const manifest = Object.freeze({
    dependencies: Object.freeze(dependencies),
    devDependencies: Object.freeze(devDependencies),
  });
  const stack = detectTechStack(manifest);
  assert.deepEqual(stack, detectTechStack({
    dependencies: Object.fromEntries(Object.entries(dependencies).reverse()),
    devDependencies: Object.fromEntries(Object.entries(devDependencies).reverse()),
  }));
  assert.deepEqual(stack.technologies.map(({ name, packages }) => [name, packages]), [
    ["React", ["react", "react-dom"]],
    ["Prisma", ["@prisma/client", "prisma"]],
    ["AWS SDK", ["aws-sdk", "@aws-sdk/client-s3"]],
    ["Stripe", ["stripe", "@stripe/stripe-js"]],
  ]);
});

test("counts unknown packages but does not recognize partial matches or type declarations", () => {
  assert.deepEqual(detectTechStack({
    dependencies: {
      "@types/react": "19", "@types/node": "20", "@types/pg": "8", "next-helper": "1",
      "@aws-sdk/unrecognized-package": "1", "@radix-ui/unrecognized-package": "1",
      "eslint-config-next": "16", "unrelated-library": "1", "axios-extra": "1",
    },
    devDependencies: { "@types/react": "19", "vite-plugin-custom": "1" },
  }), { technologies: [], dependencyCount: 10 });
});

test("does not infer database providers or other framework prerequisites", () => {
  const stack = detectTechStack({
    dependencies: { next: "15", "@prisma/client": "6", "drizzle-orm": "1", knex: "3", mongoose: "8" },
  });
  assert.deepEqual(stack.technologies.map(({ name }) => name), ["Next.js", "Prisma", "Drizzle", "Mongoose", "Knex"]);
  assert.ok(stack.technologies.every(({ confidence }) => confidence === "direct"));
  assert.ok(stack.technologies.every(({ category }) => category !== "Databases & Database Drivers"));
});

test("a provider-neutral OpenID Connect library does not imply Auth0", () => {
  assert.deepEqual(detectTechStack({ dependencies: { "express-openid-connect": "2" } }), {
    technologies: [
      { name: "Express OpenID Connect", category: "Authentication & Authorization", packages: ["express-openid-connect"], dependencyType: "runtime", confidence: "direct" },
    ],
    dependencyCount: 1,
  });
});

test("ignores peer, optional, workspace, script, and package metadata evidence", () => {
  assert.deepEqual(detectTechStack({
    name: "react", description: "Built with Next.js", scripts: { test: "vitest" },
    peerDependencies: { react: "19" }, optionalDependencies: { pg: "8" },
    workspaces: [{ dependencies: { vue: "3" } }],
  }), { technologies: [], dependencyCount: 0 });
});

test("registry entries have unique names and unique exact package names", () => {
  assert.equal(new Set(technologyRegistry.map(({ name }) => name)).size, technologyRegistry.length);
  for (const { name, packages } of technologyRegistry) {
    assert.ok(name.trim().length > 0);
    assert.ok(packages.length > 0, name);
    assert.equal(new Set(packages).size, packages.length, name);
    assert.ok(packages.every((pkg) => /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(pkg) && !pkg.startsWith("@types/")), name);
  }
});
