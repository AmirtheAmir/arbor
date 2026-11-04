import type {
  ClassifiedRepositoryFile,
  FileCategory,
  FileSourceEvidence,
  RepositoryFileClassification,
  RepositoryTree,
  RepositoryTreeItem,
} from "@/types/repository";

// These patterns limit category checks to relevant source, route, and config files.
const sourceFile = /\.(?:[cm]?[jt]s|[jt]sx)$/i;
const routeFile = /\.(?:[jt]sx?|mdx)$/i;
const configurationFile =
  /^(?:package(?:-lock)?\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|[jt]sconfig(?:\.[^.]+)?\.json|(?:next|vite|vitest|jest|playwright|cypress|tailwind|postcss|eslint|prettier|babel|webpack|rollup)\.config\.[^.]+|\.eslintrc(?:\.[^.]+)?|\.prettierrc(?:\.[^.]+)?|\.env(?:\.[^.]+)?|\.gitignore|\.npmrc|dockerfile|docker-compose\.[^.]+|components\.json)$/i;

type FileRole = Pick<
  ClassifiedRepositoryFile,
  "category" | "role" | "routeConventions"
>;

/**
 * Assigns a category and role to a file using tree and optional source clues.
 * Rules run from specific cases (tests and framework routes) to general ones
 * (components and Other), so an API route or test is not labeled as a utility.
 */
function roleForFile(
  file: RepositoryTreeItem,
  evidence?: FileSourceEvidence,
): FileRole {
  const segments = file.path.split("/");
  const directories = segments
    .slice(0, -1)
    .map((segment) => segment.toLowerCase());
  const name = segments[segments.length - 1];
  const lowerName = name.toLowerCase();
  const stem = name.replace(/\.[^.]+$/, "");
  const lowerStem = stem.toLowerCase();
  const isSource = sourceFile.test(name);
  const isRouteFile = routeFile.test(name);
  const inDirectory = (...names: string[]) =>
    directories.some((directory) => names.includes(directory));
  const app = /^(?:(?:apps|packages)\/[^/]+\/)?(?:src\/)?app\/(.+)$/i.exec(
    file.path,
  );
  const pages = /^(?:(?:apps|packages)\/[^/]+\/)?(?:src\/)?pages\/(.+)$/i.exec(
    file.path,
  );
  const appSegments = app?.[1].split("/").slice(0, -1) ?? [];
  const inApp =
    !!app && !appSegments.some((segment) => segment.startsWith("_"));
  const inPages = !!pages;
  const routeConventions = inApp
    ? [
        ...(appSegments.some((segment) => segment.startsWith("@"))
          ? ["Parallel route"]
          : []),
        ...(appSegments.some((segment) => /^\((?:\.{1,3})\)/.test(segment))
          ? ["Intercepting route"]
          : []),
        ...(appSegments.some((segment) => /^\([^.)][^/]*\)$/.test(segment))
          ? ["Route group"]
          : []),
      ]
    : [];
  const classified = (category: FileCategory, role: string): FileRole => ({
    category,
    role,
    ...(routeConventions.length ? { routeConventions } : {}),
  });

  if (inDirectory("node_modules", "vendor", "vendored")) {
    return classified("Generated", "Vendored file");
  }
  if (inDirectory("dist", "build", ".next", "out", "coverage")) {
    return classified("Generated", "Build output");
  }
  if (
    inDirectory("generated", "__generated__", "gen") ||
    /(?:\.generated\.|\.g\.|\.gen\.)/i.test(name)
  ) {
    return classified(
      "Generated",
      /(?:\.d\.ts$|types?\.)/i.test(name)
        ? "Generated types"
        : /(?:client|api)/i.test(name)
          ? "Generated API client"
          : "Generated file",
    );
  }

  if (/(?:^|\/)(?:__snapshots__\/|[^/]+\.snap(?:shot)?$)/i.test(file.path)) {
    return classified("Tests", "Snapshot");
  }
  if (
    inDirectory("fixtures", "__fixtures__") ||
    /(?:^|[._-])fixture\.[^.]+$/i.test(name)
  ) {
    return classified("Tests", "Fixture");
  }
  if (
    inDirectory("mocks", "__mocks__") ||
    /(?:^|[._-])mock\.[^.]+$/i.test(name)
  ) {
    return classified("Tests", "Mock");
  }
  if (
    inDirectory("benchmarks", "benchmark") ||
    /(?:^|[._-])bench(?:mark)?\.[^.]+$/i.test(name)
  ) {
    return classified("Tests", "Benchmark");
  }

  if (
    inDirectory("__tests__", "tests", "test", "e2e", "cypress") ||
    /(?:^|[._-])(?:test|spec|e2e)\.[^.]+$/i.test(name)
  ) {
    return classified(
      "Tests",
      inDirectory("e2e", "cypress") || /\.e2e\./i.test(name)
        ? "End-to-end test"
        : "Automated test",
    );
  }

  if (
    inApp &&
    /^(?:sitemap|robots|manifest|opengraph-image|twitter-image|icon|apple-icon|favicon)(?:\.[^.]+)?$/i.test(
      name.replace(
        /\.(?:[jt]sx?|mdx|json|xml|txt|png|jpg|jpeg|webp|ico)$/i,
        "",
      ),
    )
  ) {
    const metadataName = lowerName.split(".")[0];
    return classified(
      "Metadata",
      `${metadataName === "opengraph-image" ? "Open Graph image" : metadataName === "twitter-image" ? "Twitter image" : metadataName[0].toUpperCase() + metadataName.slice(1)} metadata`,
    );
  }

  if (
    isSource &&
    /^(?:proxy|middleware)\.[jt]s$/i.test(name) &&
    /^(?:(?:(?:apps|packages)\/[^/]+\/)?(?:src\/)?)(?:proxy|middleware)\.[jt]s$/i.test(
      file.path,
    )
  ) {
    return classified(
      "Middleware",
      lowerStem === "proxy" ? "Request proxy" : "Legacy middleware",
    );
  }

  if (inApp && isSource && lowerStem === "route")
    return classified("API Routes", "App Router HTTP handler");
  if (inPages && isSource && pages[1].startsWith("api/"))
    return classified("API Routes", "Pages Router API handler");

  if (inApp && isRouteFile) {
    if (lowerStem === "layout")
      return classified(
        "Layouts",
        appSegments.length ? "Nested layout" : "Root layout",
      );
    if (lowerStem === "template") return classified("Layouts", "Template");
    if (lowerStem === "page") return classified("Pages", "App Router page");
    const boundaries: Record<string, string> = {
      loading: "Loading boundary",
      error: "Error boundary",
      "global-error": "Global error boundary",
      "not-found": "Not-found boundary",
      default: "Parallel route fallback",
    };
    if (boundaries[lowerStem])
      return classified("Render Boundaries", boundaries[lowerStem]);
  }

  if (inPages && isRouteFile) {
    if (lowerStem === "_app")
      return classified("Layouts", "Pages Router app shell");
    if (lowerStem === "_document")
      return classified("Layouts", "Pages Router document shell");
    if (!lowerStem.startsWith("_") && !["404", "500"].includes(lowerStem)) {
      return classified("Pages", "Pages Router page");
    }
  }

  if (evidence?.hasUseServerDirective)
    return classified("Server Actions", "Server action module");

  if (/\.d\.[cm]?ts$/i.test(name))
    return classified("Types", "Ambient type declaration");
  if (
    evidence?.declarationsOnly ||
    (inDirectory("types", "typings", "interfaces") && isSource)
  ) {
    return classified("Types", "Type contract");
  }

  if (/\.(?:css|scss|sass|less)$/i.test(name)) {
    return classified(
      "Styling",
      /\.module\./i.test(name)
        ? "Scoped stylesheet"
        : /^(?:global|globals|index)\./i.test(name)
          ? "Global stylesheet"
          : "Stylesheet",
    );
  }

  if (/\.(?:svg|png|jpe?g|gif|webp|avif|ico|bmp)$/i.test(name))
    return classified(
      "Assets",
      /\.svg$/i.test(name) ? "SVG asset" : "Image asset",
    );
  if (/\.(?:woff2?|ttf|otf|eot)$/i.test(name))
    return classified("Assets", "Font asset");
  if (/\.(?:mp3|wav|ogg|flac|aac|m4a)$/i.test(name))
    return classified("Assets", "Audio asset");
  if (/\.(?:mp4|webm|mov|avi|mkv)$/i.test(name))
    return classified("Assets", "Video asset");

  if (/\.(?:md|mdx)$/i.test(name))
    return classified(
      "Content",
      /\.mdx$/i.test(name) ? "MDX content" : "Markdown document",
    );
  if (
    (inDirectory("locales", "locale", "i18n", "translations", "messages") ||
      /(?:^|[._-])(?:locale|translations|messages)\./i.test(name)) &&
    /\.(?:json|ya?ml|[jt]s)$/i.test(name)
  ) {
    return classified("Content", "Localization catalog");
  }

  if (/\.sql$/i.test(name))
    return classified(
      "Database",
      inDirectory("migrations", "migration")
        ? "SQL migration"
        : "SQL schema or query",
    );
  if (/\.prisma$/i.test(name)) return classified("Database", "ORM schema");
  if (/^(?:prisma|drizzle|typeorm|sequelize|knex)\.config\./i.test(name))
    return classified("Database", "ORM configuration");
  if (
    isSource &&
    inDirectory("db", "database", "prisma") &&
    /^(?:schema|models?|migration[s]?)\./i.test(name)
  ) {
    return classified(
      "Database",
      /migration/i.test(name) ? "Database migration" : "Database schema",
    );
  }

  if (
    /^(?:dockerfile|containerfile)(?:\.[^.]+)?$/i.test(name) ||
    /^(?:docker-compose|compose)\.[^.]+$/i.test(name)
  )
    return classified("Infrastructure", "Container configuration");
  if (
    /^\.github\/workflows\//i.test(file.path) ||
    /^\.gitlab-ci\.yml$/i.test(file.path)
  )
    return classified("Infrastructure", "CI workflow");
  if (
    /^(?:vercel|netlify|fly|render|wrangler)\.(?:json|toml|ya?ml|js|ts)$/i.test(
      name,
    ) ||
    /\.(?:tf|tfvars)$/i.test(name) ||
    inDirectory("infra", "infrastructure", "terraform")
  )
    return classified("Infrastructure", "Deployment configuration");

  if (evidence?.createsContext || /Context\.[jt]sx?$/i.test(name))
    return classified("State", "React context");
  if (evidence?.providesContext || /Provider\.[jt]sx?$/i.test(name))
    return classified("State", "React provider");
  if (
    isSource &&
    (inDirectory("stores", "store") || /Store\.[jt]sx?$/i.test(name))
  )
    return classified("State", "Store");
  if (
    isSource &&
    (inDirectory("reducers", "reducer") || /Reducer\.[jt]sx?$/i.test(name))
  )
    return classified("State", "Reducer");

  if (configurationFile.test(lowerName) || inDirectory("config", "configs")) {
    return classified("Configuration", "Project configuration");
  }

  if (
    isSource &&
    (inDirectory("hooks") || /^use[A-Z0-9]/.test(stem) || /\.hook$/i.test(stem))
  ) {
    return classified("Hooks", "React hook");
  }

  if (
    isSource &&
    (inDirectory("services", "service", "clients", "client", "api") ||
      /(?:\.service|\.client|Service|Client)$/.test(stem) ||
      /^(?:fetch|request)[A-Z]/.test(stem))
  ) {
    return classified("Services", "Service or client");
  }

  if (
    isSource &&
    (inDirectory("utils", "util", "utilities", "helpers", "helper", "lib") ||
      /(?:\.util|\.helper|Util|Helper)$/.test(stem))
  ) {
    return classified("Utilities", "Utility module");
  }

  if (isRouteFile && (inDirectory("layouts") || /Layout$/.test(stem))) {
    return classified("Layouts", "UI layout");
  }

  if (
    isRouteFile &&
    (inDirectory("components", "ui") ||
      (/\.(?:tsx|jsx)$/i.test(name) && /^[A-Z]/.test(stem)) ||
      (inApp &&
        ["loading", "error", "global-error", "not-found", "default"].includes(
          lowerStem,
        )))
  ) {
    return classified("Components", "UI component");
  }

  return classified("Other", "Unclassified file");
}

/**
 * Classifies file entries from the Git tree and totals each category.
 * Directories are omitted because the categories describe files, while the
 * copied file records retain their original tree metadata for the UI.
 */
export function classifyRepositoryFiles(
  tree: RepositoryTree,
  sourceEvidence: ReadonlyMap<string, FileSourceEvidence> = new Map(),
): RepositoryFileClassification {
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
    "Render Boundaries": 0,
    Metadata: 0,
    Middleware: 0,
    "Server Actions": 0,
    State: 0,
    Types: 0,
    Styling: 0,
    Assets: 0,
    Content: 0,
    Database: 0,
    Infrastructure: 0,
    Generated: 0,
    Other: 0,
  };

  const files = tree.items
    .filter((item) => item.type === "file")
    .map((file) => {
      const classification = roleForFile(file, sourceEvidence.get(file.path));
      counts[classification.category] += 1;
      return { ...file, ...classification };
    });

  return { files, counts };
}
