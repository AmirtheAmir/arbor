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
    ["src/app/page.tsx", "Routing"],
    ["src/app/(shop)/@modal/(.)product/page.tsx", "Routing"],
    ["src/app/loading.tsx", "Routing"],
    ["src/app/error.tsx", "Routing"],
    ["src/app/not-found.tsx", "Routing"],
    ["src/app/template.tsx", "Routing"],
    ["src/app/@modal/default.tsx", "Routing"],
    ["src/app/sitemap.ts", "Routing"],
    ["src/app/robots.ts", "Routing"],
    ["src/app/manifest.ts", "Routing"],
    ["src/app/opengraph-image.tsx", "Routing"],
    ["src/proxy.ts", "API & Integration"],
    ["middleware.ts", "API & Integration"],
  ];
  const result = classify(cases.map(([path]) => path));
  for (const [path, category] of cases) {
    const file = result.files.find((item) => item.path === path);
    assert.equal(file.category, category, path);
  }
  assert.deepEqual(result.files[1].routeConventions, ["Parallel route", "Intercepting route", "Route group"]);
  assert.deepEqual(result.files.find((file) => file.path === "src/app/@modal/default.tsx").routeConventions, ["Parallel route"]);
  const graph = buildGraph(result, { imports: [], exports: [], relationships: [] });
  assert.equal(graph.nodes[1].category, "Routing");
  assert.ok(graph.nodes.every((node) => !("role" in node)));
  assert.equal(result.files[0].format, ".tsx");
});

test("classifies non-code files, support files, state, types, and generated output", () => {
  const cases = [
    ["src/state/CartContext.tsx", "Application Logic"],
    ["src/providers/AuthProvider.tsx", "Application Logic"],
    ["src/stores/cartStore.ts", "Application Logic"],
    ["src/reducers/cartReducer.ts", "Application Logic"],
    ["src/types/product.ts", "Data"],
    ["src/global.d.ts", "Data"],
    ["src/app/globals.css", "UI"],
    ["src/components/Card.module.scss", "UI"],
    ["src/styles/theme.sass", "UI"],
    ["src/styles/theme.less", "UI"],
    ["src/assets/icon.svg", "Assets"],
    ["public/hero.png", "Assets"],
    ["public/hero.webp", "Assets"],
    ["src/assets/font.woff2", "Assets"],
    ["src/assets/font.ttf", "Assets"],
    ["public/intro.mp3", "Assets"],
    ["public/intro.mp4", "Assets"],
    ["README.md", "Content"],
    ["content/guide.mdx", "Content"],
    ["src/locales/en.json", "Data"],
    ["db/migrations/001_init.sql", "Data"],
    ["prisma/schema.prisma", "Data"],
    ["drizzle.config.ts", "Data"],
    ["src/db/schema.ts", "Data"],
    ["Dockerfile", "Configuration"],
    [".github/workflows/ci.yml", "Configuration"],
    ["vercel.json", "Configuration"],
    ["tests/fixtures/product.ts", "Testing"],
    ["tests/mocks/api.ts", "Testing"],
    ["tests/__snapshots__/cart.snap", "Testing"],
    ["benchmarks/cart.bench.ts", "Testing"],
    ["src/generated/apiClient.ts", "API & Integration"],
    ["src/generated/database.types.ts", "Data"],
    ["dist/index.js", "Other"],
  ];
  const result = classify(cases.map(([path]) => path));
  for (const [path, category] of cases) {
    const file = result.files.find((item) => item.path === path);
    assert.equal(file.category, category, path);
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
  assert.deepEqual(result.files.map(({ category }) => category), [
    "Application Logic",
    "Application Logic",
    "Data",
    "Application Logic",
    "Other",
  ]);
});
