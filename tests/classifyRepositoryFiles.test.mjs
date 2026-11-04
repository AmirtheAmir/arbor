import assert from "node:assert/strict";
import test from "node:test";
import { Project } from "ts-morph";
import { analyzeFileSourceEvidence } from "../src/lib/analysis/analyzeFileSourceEvidence.ts";
import { classifyRepositoryFiles } from "../src/lib/analysis/classifyRepositoryFiles.ts";
import { buildGraph } from "../src/lib/visualization/buildGraph.ts";

function classify(paths, evidence) {
  return classifyRepositoryFiles({
    sha: "tree",
    items: paths.map((path) => ({ path, name: path.split("/").at(-1), type: "file", sha: path })),
  }, evidence);
}

test("classifies framework conventions and preserves routing context", () => {
  const cases = [
    ["src/app/page.tsx", "Pages", "App Router page"],
    ["src/app/(shop)/@modal/(.)product/page.tsx", "Pages", "App Router page"],
    ["src/app/loading.tsx", "Render Boundaries", "Loading boundary"],
    ["src/app/error.tsx", "Render Boundaries", "Error boundary"],
    ["src/app/not-found.tsx", "Render Boundaries", "Not-found boundary"],
    ["src/app/template.tsx", "Layouts", "Template"],
    ["src/app/@modal/default.tsx", "Render Boundaries", "Parallel route fallback"],
    ["src/app/sitemap.ts", "Metadata", "Sitemap metadata"],
    ["src/app/robots.ts", "Metadata", "Robots metadata"],
    ["src/app/manifest.ts", "Metadata", "Manifest metadata"],
    ["src/app/opengraph-image.tsx", "Metadata", "Open Graph image metadata"],
    ["src/proxy.ts", "Middleware", "Request proxy"],
    ["middleware.ts", "Middleware", "Legacy middleware"],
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
});

test("classifies non-code files, support files, state, types, and generated output", () => {
  const cases = [
    ["src/state/CartContext.tsx", "State", "React context"],
    ["src/providers/AuthProvider.tsx", "State", "React provider"],
    ["src/stores/cartStore.ts", "State", "Store"],
    ["src/reducers/cartReducer.ts", "State", "Reducer"],
    ["src/types/product.ts", "Types", "Type contract"],
    ["src/global.d.ts", "Types", "Ambient type declaration"],
    ["src/app/globals.css", "Styling", "Global stylesheet"],
    ["src/components/Card.module.scss", "Styling", "Scoped stylesheet"],
    ["src/styles/theme.sass", "Styling", "Stylesheet"],
    ["src/styles/theme.less", "Styling", "Stylesheet"],
    ["src/assets/icon.svg", "Assets", "SVG asset"],
    ["public/hero.png", "Assets", "Image asset"],
    ["public/hero.webp", "Assets", "Image asset"],
    ["src/assets/font.woff2", "Assets", "Font asset"],
    ["src/assets/font.ttf", "Assets", "Font asset"],
    ["public/intro.mp3", "Assets", "Audio asset"],
    ["public/intro.mp4", "Assets", "Video asset"],
    ["README.md", "Content", "Markdown document"],
    ["content/guide.mdx", "Content", "MDX content"],
    ["src/locales/en.json", "Content", "Localization catalog"],
    ["db/migrations/001_init.sql", "Database", "SQL migration"],
    ["prisma/schema.prisma", "Database", "ORM schema"],
    ["drizzle.config.ts", "Database", "ORM configuration"],
    ["src/db/schema.ts", "Database", "Database schema"],
    ["Dockerfile", "Infrastructure", "Container configuration"],
    [".github/workflows/ci.yml", "Infrastructure", "CI workflow"],
    ["vercel.json", "Infrastructure", "Deployment configuration"],
    ["tests/fixtures/product.ts", "Tests", "Fixture"],
    ["tests/mocks/api.ts", "Tests", "Mock"],
    ["tests/__snapshots__/cart.snap", "Tests", "Snapshot"],
    ["benchmarks/cart.bench.ts", "Tests", "Benchmark"],
    ["src/generated/apiClient.ts", "Generated", "Generated API client"],
    ["src/generated/database.types.ts", "Generated", "Generated types"],
    ["dist/index.js", "Generated", "Build output"],
  ];
  const result = classify(cases.map(([path]) => path));
  for (const [path, category, role] of cases) {
    const file = result.files.find((item) => item.path === path);
    assert.deepEqual([file.category, file.role], [category, role], path);
  }
  assert.equal(Object.values(result.counts).reduce((sum, count) => sum + count, 0), cases.length);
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
    ["Server Actions", "Server action module"],
    ["Server Actions", "Server action module"],
    ["Types", "Type contract"],
    ["State", "React context"],
    ["Other", "Unclassified file"],
  ]);
});
