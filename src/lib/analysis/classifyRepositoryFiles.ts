import type {
  FileCategory,
  RepositoryFileClassification,
  RepositoryTree,
  RepositoryTreeItem,
} from "@/types/repository";

// These patterns limit category checks to relevant source, route, and config files.
const sourceFile = /\.(?:[cm]?[jt]s|[jt]sx)$/i;
const routeFile = /\.(?:[jt]sx?|mdx)$/i;
const configurationFile = /^(?:package(?:-lock)?\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|[jt]sconfig(?:\.[^.]+)?\.json|(?:next|vite|vitest|jest|playwright|cypress|tailwind|postcss|eslint|prettier|babel|webpack|rollup)\.config\.[^.]+|\.eslintrc(?:\.[^.]+)?|\.prettierrc(?:\.[^.]+)?|\.env(?:\.[^.]+)?|\.gitignore|\.npmrc|dockerfile|docker-compose\.[^.]+|components\.json)$/i;

/**
 * Assigns one category to a file using its path, extension, and naming clues.
 * Rules run from specific cases (tests and framework routes) to general ones
 * (components and Other), so an API route or test is not labeled as a utility.
 */
function categoryForFile(file: RepositoryTreeItem): FileCategory {
  const segments = file.path.split("/");
  const directories = segments.slice(0, -1).map((segment) => segment.toLowerCase());
  const name = segments[segments.length - 1];
  const lowerName = name.toLowerCase();
  const stem = name.replace(/\.[^.]+$/, "");
  const lowerStem = stem.toLowerCase();
  const isSource = sourceFile.test(name);
  const isRouteFile = routeFile.test(name);
  const inDirectory = (...names: string[]) =>
    directories.some((directory) => names.includes(directory));
  const inApp = inDirectory("app");
  const inPages = inDirectory("pages");

  if (
    inDirectory("__tests__", "tests", "test", "e2e", "cypress") ||
    /(?:^|[._-])(?:test|spec|e2e)\.[^.]+$/i.test(name)
  ) {
    return "Tests";
  }

  if (isSource && ((inApp && lowerStem === "route") || (inPages && inDirectory("api")))) {
    return "API Routes";
  }

  if (
    isRouteFile &&
    ((inApp && (lowerStem === "layout" || lowerStem === "template")) ||
      (inPages && ["_app", "_document"].includes(lowerStem)))
  ) {
    return "Layouts";
  }

  if (isRouteFile && ((inApp && lowerStem === "page") || inPages)) {
    return "Pages";
  }

  if (configurationFile.test(lowerName) || inDirectory("config", "configs")) {
    return "Configuration";
  }

  if (
    isSource &&
    (inDirectory("hooks") || /^use[A-Z0-9]/.test(stem) || /\.hook$/i.test(stem))
  ) {
    return "Hooks";
  }

  if (
    isSource &&
    (inDirectory("services", "service", "clients", "client", "api") ||
      /(?:\.service|\.client|Service|Client)$/.test(stem) ||
      /^(?:fetch|request)[A-Z]/.test(stem))
  ) {
    return "Services";
  }

  if (
    isSource &&
    (inDirectory("utils", "util", "utilities", "helpers", "helper", "lib") ||
      /(?:\.util|\.helper|Util|Helper)$/.test(stem))
  ) {
    return "Utilities";
  }

  if (isRouteFile && (inDirectory("layouts") || /Layout$/.test(stem))) {
    return "Layouts";
  }

  if (
    isRouteFile &&
    (inDirectory("components", "ui") ||
      (/\.(?:tsx|jsx)$/i.test(name) && /^[A-Z]/.test(stem)) ||
      (inApp && ["loading", "error", "global-error", "not-found", "default"].includes(lowerStem)))
  ) {
    return "Components";
  }

  return "Other";
}

/**
 * Classifies file entries from the Git tree and totals each category.
 * Directories are omitted because the categories describe files, while the
 * copied file records retain their original tree metadata for the UI.
 */
export function classifyRepositoryFiles(tree: RepositoryTree): RepositoryFileClassification {
  const counts: Record<FileCategory, number> = {
    Components: 0,
    Pages: 0,
    Layouts: 0,
    "API Routes": 0,
    Hooks: 0,
    Utilities: 0,
    Services: 0,
    Configuration: 0,
    Tests: 0,
    Other: 0,
  };

  const files = tree.items
    .filter((item) => item.type === "file")
    .map((file) => {
      const category = categoryForFile(file);
      counts[category] += 1;
      return { ...file, category };
    });

  return { files, counts };
}
