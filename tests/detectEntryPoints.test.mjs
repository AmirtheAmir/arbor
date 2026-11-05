import assert from "node:assert/strict";
import test from "node:test";
import { classifyRepositoryFiles } from "../src/components/organisms/RepositoryGraph/analysis/classifyRepositoryFiles.ts";
import { detectEntryPoints } from "../src/components/organisms/RepositoryDetail/analysis/detectEntryPoints.ts";

function detect(paths, imports = []) {
  const tree = {
    sha: "tree",
    items: paths.map((path) => ({ path, name: path.split("/").at(-1), type: "file", sha: path })),
  };
  return detectEntryPoints(tree, classifyRepositoryFiles(tree), {
    imports,
    exports: [],
    relationships: [],
  });
}

test("detects Next App Router paths without including special components", () => {
  assert.deepEqual(detect([
    "src/app/page.tsx",
    "src/app/layout.tsx",
    "src/app/(shop)/products/[id]/page.tsx",
    "src/app/api/orders/[id]/route.ts",
    "src/app/docs/page.mdx",
    "src/app/(shop)/loading.tsx",
    "src/app/(shop)/products/[id]/layout.tsx",
    "src/app/@modal/page.tsx",
    "src/components/page.tsx",
  ]), [
    { path: "src/app/page.tsx", type: "Page", route: "/" },
    { path: "src/app/layout.tsx", type: "Application Entry", route: null },
    { path: "src/app/(shop)/products/[id]/page.tsx", type: "Page", route: "/products/[id]" },
    { path: "src/app/@modal/page.tsx", type: "Page", route: null },
    { path: "src/app/docs/page.mdx", type: "Page", route: "/docs" },
    { path: "src/app/api/orders/[id]/route.ts", type: "API Route", route: "/api/orders/[id]" },
  ]);
});

test("detects Pages Router routes and a React bootstrap only with import evidence", () => {
  assert.deepEqual(detect([
    "pages/index.jsx", "pages/blog/[...slug].tsx", "pages/api/users.ts",
    "pages/_app.tsx", "pages/_document.tsx", "pages/404.tsx",
    "src/main.tsx", "src/index.tsx", "src/components/Card.tsx",
  ], [{ filePath: "src/main.tsx", moduleSpecifier: "react-dom/client", isTypeOnly: false }]), [
    { path: "pages/index.jsx", type: "Page", route: "/" },
    { path: "pages/_app.tsx", type: "Application Entry", route: null },
    { path: "src/main.tsx", type: "Application Entry", route: null },
    { path: "pages/blog/[...slug].tsx", type: "Page", route: "/blog/[...slug]" },
    { path: "pages/api/users.ts", type: "API Route", route: "/api/users" },
  ]);
});
