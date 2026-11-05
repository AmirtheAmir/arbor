import type { ModuleAnalysisResult } from "@/types/moduleRelationships";
import type {
  RepositoryEntryPoint,
  RepositoryFileClassification,
  RepositoryTree,
} from "@/types/repository";

const ROUTE_EXTENSION = /\.(?:[cm]?[jt]s|[jt]sx|mdx)$/i;
const REACT_BOOTSTRAP = /^(?:(?:src\/)?(?:main|index))\.[jt]sx?$/i;

/** Turn Next.js folder segments into a URL pattern without inventing parameters. */
function routeFromSegments(segments: string[]): string | null {
  const routeSegments: string[] = [];
  for (const segment of segments) {
    // Route groups change organization, not the URL. Parallel and intercepting
    // routes depend on context, so their URL cannot be inferred from this path.
    if (/^\([^./][^/]*\)$/.test(segment)) continue;
    if (
      segment.startsWith("@") ||
      segment.startsWith("(.)") ||
      segment.startsWith("(..)") ||
      segment.startsWith("(...)")
    )
      return null;
    routeSegments.push(segment);
  }
  return `/${routeSegments.join("/")}`;
}

/**
 * Detects Next.js route files and React application bootstraps from the tree.
 * Classification excludes tests and ordinary components. React main/index
 * files additionally need a react-dom import, since names alone are ambiguous.
 */
export function detectEntryPoints(
  tree: RepositoryTree,
  classification: RepositoryFileClassification,
  modules: ModuleAnalysisResult,
): RepositoryEntryPoint[] {
  const classifications = new Map(
    classification.files.map((file) => [file.path, file]),
  );
  const reactBootstrapFiles = new Set(
    modules.imports
      .filter(
        (item) =>
          /^react-dom(?:\/client)?$/.test(item.moduleSpecifier) &&
          !item.isTypeOnly,
      )
      .map((item) => item.filePath),
  );
  const entryPoints: RepositoryEntryPoint[] = [];

  for (const item of tree.items) {
    if (
      item.type !== "file" ||
      !ROUTE_EXTENSION.test(item.path) ||
      classifications.get(item.path)?.category === "Testing"
    )
      continue;

    const app = /^(?:src\/)?app\/(.+)$/.exec(item.path);
    if (app) {
      const segments = app[1].split("/");
      const fileName = segments.pop()!.replace(ROUTE_EXTENSION, "");
      // Next.js private folders are not part of the route tree.
      if (segments.some((segment) => segment.startsWith("_"))) continue;
      if (fileName === "page" && classifications.get(item.path)?.role === "App Router page") {
        const route = routeFromSegments(segments);
        entryPoints.push({ path: item.path, type: "Page", route });
      } else if (
        fileName === "route" &&
        classifications.get(item.path)?.role === "App Router HTTP handler"
      ) {
        const route = routeFromSegments(segments);
        entryPoints.push({ path: item.path, type: "API Route", route });
      } else if (
        fileName === "layout" &&
        segments.length === 0 &&
        classifications.get(item.path)?.role === "Root layout"
      ) {
        entryPoints.push({
          path: item.path,
          type: "Application Entry",
          route: null,
        });
      }
      continue;
    }

    const pages = /^(?:src\/)?pages\/(.+)$/.exec(item.path);
    if (pages) {
      const segments = pages[1].replace(ROUTE_EXTENSION, "").split("/");
      const fileName = segments.at(-1)!;
      if (segments.length === 1 && fileName === "_app") {
        entryPoints.push({
          path: item.path,
          type: "Application Entry",
          route: null,
        });
      } else if (
        !fileName.startsWith("_") &&
        !["404", "500"].includes(fileName) &&
        classifications.get(item.path)?.role ===
          (segments[0] === "api" ? "Pages Router API handler" : "Pages Router page")
      ) {
        if (fileName === "index") segments.pop();
        const route = routeFromSegments(segments);
        entryPoints.push({
          path: item.path,
          type: segments[0] === "api" ? "API Route" : "Page",
          route,
        });
      }
      continue;
    }

    if (REACT_BOOTSTRAP.test(item.path) && reactBootstrapFiles.has(item.path)) {
      entryPoints.push({
        path: item.path,
        type: "Application Entry",
        route: null,
      });
    }
  }

  // Show the home page and app shell first, as users see them in the overview.
  const rank = (entry: RepositoryEntryPoint) =>
    entry.type === "Page" && entry.route === "/"
      ? 0
      : entry.type === "Application Entry"
        ? 1
        : entry.type === "Page"
          ? 2
          : 3;
  return entryPoints.sort(
    (a, b) => rank(a) - rank(b) || a.path.localeCompare(b.path),
  );
}
