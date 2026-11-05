import assert from "node:assert/strict";
import test from "node:test";
import { Project } from "ts-morph";
import { analyzeFileSourceEvidence } from "../src/components/organisms/RepositoryGraph/analysis/analyzeFileSourceEvidence.ts";
import { classifyRepositoryFiles } from "../src/components/organisms/RepositoryGraph/analysis/classifyRepositoryFiles.ts";
import { buildGraph } from "../src/components/organisms/RepositoryGraph/visualization/buildGraph.ts";

function classify(paths, evidence) {
  return classifyRepositoryFiles({
    sha: "tree",
    items: paths.map((path) => ({ path, name: path.split("/").at(-1), type: "file", sha: path })),
  }, evidence);
}

test("classifies framework conventions and preserves routing context", () => {
  const cases = [
    ["src/app/page.tsx", "Routing", "App Router page"],
    ["src/app/(shop)/@modal/(.)product/page.tsx", "Routing", "App Router page"],
    ["src/app/loading.tsx", "Routing", "Loading boundary"],
    ["src/app/error.tsx", "Routing", "Error boundary"],
    ["src/app/not-found.tsx", "Routing", "Not-found boundary"],
    ["src/app/template.tsx", "Routing", "Template"],
    ["src/app/@modal/default.tsx", "Routing", "Parallel route fallback"],
    ["src/app/sitemap.ts", "Routing", "Sitemap metadata"],
    ["src/app/robots.ts", "Routing", "Robots metadata"],
    ["src/app/manifest.ts", "Routing", "Manifest metadata"],
    ["src/app/opengraph-image.tsx", "Routing", "Open Graph image metadata"],
    ["src/proxy.ts", "API & Integration", "Request proxy"],
    ["middleware.ts", "API & Integration", "Legacy middleware"],
  ];
  const result = classify(cases.map(([path]) => path));
  for (const [path, category, role] of cases) {
    const file = result.files.find((item) => item.path === path);
    assert.deepEqual([file.category, file.role], [category, role], path);
  }
  assert.deepEqual(result.files[1].routeConventions, ["Parallel route", "Intercepting route", "Route group"]);
  assert.deepEqual(result.files.find((file) => file.path === "src/app/@modal/default.tsx").routeConventions, ["Parallel route"]);
  const graph = buildGraph(result, { imports: [], exports: [], relationships: [] });
  assert.deepEqual(graph.nodes[1].routeConventions, ["Parallel route", "Intercepting route", "Route group"]);
  assert.equal(graph.nodes[1].role, "App Router page");
  assert.equal(result.files[0].format, ".tsx");
});

test("classifies non-code files, support files, state, types, and generated output", () => {
  const cases = [
    ["src/state/CartContext.tsx", "Application Logic", "React context"],
    ["src/providers/AuthProvider.tsx", "Application Logic", "React provider"],
    ["src/stores/cartStore.ts", "Application Logic", "Store"],
    ["src/reducers/cartReducer.ts", "Application Logic", "Reducer"],
    ["src/types/product.ts", "Data", "Type contract"],
    ["src/global.d.ts", "Data", "Ambient type declaration"],
    ["src/app/globals.css", "UI", "Global stylesheet"],
    ["src/components/Card.module.scss", "UI", "Scoped stylesheet"],
    ["src/styles/theme.sass", "UI", "Stylesheet"],
    ["src/styles/theme.less", "UI", "Stylesheet"],
    ["src/assets/icon.svg", "Assets", "SVG asset"],
    ["public/hero.png", "Assets", "Image asset"],
    ["public/hero.webp", "Assets", "Image asset"],
    ["src/assets/font.woff2", "Assets", "Font asset"],
    ["src/assets/font.ttf", "Assets", "Font asset"],
    ["public/intro.mp3", "Assets", "Audio asset"],
    ["public/intro.mp4", "Assets", "Video asset"],
    ["README.md", "Content", "Markdown document"],
    ["content/guide.mdx", "Content", "MDX content"],
    ["src/locales/en.json", "Data", "Localization catalog"],
    ["db/migrations/001_init.sql", "Data", "SQL migration"],
    ["prisma/schema.prisma", "Data", "ORM schema"],
    ["drizzle.config.ts", "Data", "ORM configuration"],
    ["src/db/schema.ts", "Data", "Database schema"],
    ["Dockerfile", "Configuration", "Container configuration"],
    [".github/workflows/ci.yml", "Configuration", "CI workflow"],
    ["vercel.json", "Configuration", "Deployment configuration"],
    ["tests/fixtures/product.ts", "Testing", "Fixture"],
    ["tests/mocks/api.ts", "Testing", "Mock"],
    ["tests/__snapshots__/cart.snap", "Testing", "Snapshot"],
    ["benchmarks/cart.bench.ts", "Testing", "Benchmark"],
    ["src/generated/apiClient.ts", "API & Integration", "Generated API client"],
    ["src/generated/database.types.ts", "Data", "Generated types"],
    ["dist/index.js", "Other", "Build output"],
  ];
  const result = classify(cases.map(([path]) => path));
  for (const [path, category, role] of cases) {
    const file = result.files.find((item) => item.path === path);
    assert.deepEqual([file.category, file.role], [category, role], path);
  }
  assert.equal(Object.values(result.counts).reduce((sum, count) => sum + count, 0), cases.length);
  assert.equal(result.files.find((file) => file.path === "Dockerfile").format, "dockerfile");
  assert.equal(result.files.find((file) => file.path === "src/assets/icon.svg").format, ".svg");
});

test("uses parsed source for server directives, type-only modules, and React context", () => {
  const sources = [
    { path: "src/app/actions.ts", content: '"use server"; export async function save() {}' },
    { path: "src/app/orders.ts", content: 'export async function save() { "use server"; }' },
    { path: "src/contracts/order.ts", content: "export interface Order { id: string }; export type ID = string;" },
    { path: "src/state/cart.tsx", content: 'import { createContext } from "react"; export const Cart = createContext(null);' },
    { path: "src/app/client.ts", content: 'const message = "use server"; export default message;' },
  ];
  const project = new Project({ useInMemoryFileSystem: true, skipLoadingLibFiles: true });
  for (const file of sources) project.createSourceFile(`/repository/${file.path}`, file.content);
  const evidence = analyzeFileSourceEvidence(sources, project);
  const result = classify(sources.map((file) => file.path), evidence);
  assert.deepEqual(result.files.map(({ category, role }) => [category, role]), [
    ["Application Logic", "Server action module"],
    ["Application Logic", "Server action module"],
    ["Data", "Type contract"],
    ["Application Logic", "React context"],
    ["Other", "Unclassified file"],
  ]);
});
