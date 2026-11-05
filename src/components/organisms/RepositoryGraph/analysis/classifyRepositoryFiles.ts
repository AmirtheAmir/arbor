import type {
  ClassifiedRepositoryFile,
  FileCategory,
  FileClassificationAttributes,
  FileRole,
  FileRolesByCategory,
  FileSourceEvidence,
  RepositoryFileClassification,
  RepositoryTree,
  RepositoryTreeItem,
} from "@/types/repository";

// These patterns limit category checks to relevant source, route, and config files.
const sourceFile = /\.(?:[cm]?[jt]s|[jt]sx)$/i;
const routeFile = /\.(?:[jt]sx?|mdx)$/i;
const configurationFile =
  /^(?:package(?:-lock)?\.json|pnpm-(?:lock|workspace)\.yaml|yarn\.lock|bun\.lockb?|[jt]sconfig(?:\.[^.]+)?\.json|(?:next|vite|vitest|jest|playwright|cypress|tailwind|postcss|eslint|prettier|babel|webpack|rollup)\.config\.[^.]+|\.eslintrc(?:\.[^.]+)?|\.prettierrc(?:\.[^.]+)?|\.env(?:\.[^.]+)?|\.(?:gitignore|gitattributes|gitmodules|npmrc|editorconfig)|dockerfile|docker-compose\.[^.]+|(?:components|turbo|nx|biome)\.json)$/i;
const metadataRoles: Partial<Record<string, FileRolesByCategory["Routing"]>> = {
  sitemap: "Sitemap metadata",
  robots: "Robots metadata",
  manifest: "Manifest metadata",
  "opengraph-image": "Open Graph image metadata",
  "twitter-image": "Twitter image metadata",
  icon: "Icon metadata",
  "apple-icon": "Apple-icon metadata",
  favicon: "Favicon metadata",
};

type FileClassification = FileClassificationAttributes &
  Pick<ClassifiedRepositoryFile, "routeConventions">;

// After exact conventions and formats, choose the most specific observed
// behavior. Rendering wins over integrations used inside a component; broad
// state/utility roles remain available as secondary responsibilities.
const sourceRolePriority: Partial<Record<FileRole, number>> = {
  "Server action module": 0,
  "API handler": 5,
  Worker: 6,
  "Scheduled job": 6,
  "Type contract": 7,
  "Navigation component": 10,
  "React context": 20,
  "React provider": 21,
  Store: 22,
  Reducer: 23,
  "React hook": 24,
  "UI component": 30,
  "Authentication service": 40,
  "Database client": 50,
  "Database schema": 51,
  "Validation schema": 52,
  "Database access": 53,
  "HTTP client": 60,
  "State management": 65,
  "Persistence adapter": 70,
  "Domain rule": 80,
  "Utility module": 90,
};

function sourceRolesForFile(evidence?: FileSourceEvidence): FileClassificationAttributes[] {
  const roles = [...(evidence?.semanticRoles ?? [])];
  const add = (classification: FileClassificationAttributes) => {
    if (!roles.some((item) => item.role === classification.role)) roles.push(classification);
  };
  if (evidence?.hasUseServerDirective) add({ category: "Application Logic", role: "Server action module" });
  if (evidence?.declarationsOnly) add({ category: "Data", role: "Type contract" });
  if (evidence?.createsContext) add({ category: "Application Logic", role: "React context" });
  if (evidence?.providesContext) add({ category: "Application Logic", role: "React provider" });
  return roles.sort((left, right) => (sourceRolePriority[left.role] ?? 75) -
    (sourceRolePriority[right.role] ?? 75) || left.role.localeCompare(right.role));
}

function secondaryRolesForFile(primary: FileClassification, evidence?: FileSourceEvidence): FileClassificationAttributes[] {
  if (primary.category === "Testing" || ["Vendored file", "Build output", "Generated file", "Generated types", "Generated API client"].includes(primary.role)) return [];
  const roles = sourceRolesForFile(evidence);
  return roles.filter((item) => item.role !== primary.role &&
    !(item.role === "UI component" && roles.some((role) => role.role === "Navigation component")) &&
    !(item.role === "API handler" && ["App Router HTTP handler", "Pages Router API handler"].includes(primary.role)) &&
    !(item.role === "State management" && [primary, ...roles].some((role) =>
      ["React context", "React provider", "Store", "Reducer"].includes(role.role))));
}

function formatForFile(path: string): string {
  const name = path.split("/").at(-1) ?? path;
  return /\.[^.]+$/.exec(name)?.[0].toLowerCase() ?? name.toLowerCase();
}

/**
 * Assigns a category and role to a file using tree and optional source clues.
 * Priority: generated/test boundaries, exact framework and format conventions,
 * source behavior, specific filename/path hints, then broad directory hints.
 */
function roleForFile(
  file: RepositoryTreeItem,
  evidence?: FileSourceEvidence,
): FileClassification {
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
  const classified = <C extends FileCategory>(
    category: C,
    role: FileRolesByCategory[C],
  ): FileClassification => ({
    category,
    role,
    ...(routeConventions.length ? { routeConventions } : {}),
  }) as FileClassification;

  if (inDirectory("node_modules", "vendor", "vendored")) {
    return classified("Other", "Vendored file");
  }
  if (inDirectory("dist", "build", ".next", "out", "coverage")) {
    return classified("Other", "Build output");
  }
  if (
    inDirectory("generated", "__generated__", "gen") ||
    /(?:\.generated\.|\.g\.|\.gen\.)/i.test(name)
  ) {
    if (/(?:\.d\.ts$|types?\.)/i.test(name))
      return classified("Data", "Generated types");
    if (/(?:client|api)/i.test(name))
      return classified("API & Integration", "Generated API client");
    return classified("Other", "Generated file");
  }

  if (/(?:^|\/)(?:__snapshots__\/|[^/]+\.snap(?:shot)?$)/i.test(file.path)) {
    return classified("Testing", "Snapshot");
  }
  if (
    inDirectory("fixtures", "__fixtures__") ||
    /(?:^|[._-])fixture\.[^.]+$/i.test(name)
  ) {
    return classified("Testing", "Fixture");
  }
  if (
    inDirectory("mocks", "__mocks__") ||
    /(?:^|[._-])mock\.[^.]+$/i.test(name)
  ) {
    return classified("Testing", "Mock");
  }
  if (
    inDirectory("benchmarks", "benchmark") ||
    /(?:^|[._-])bench(?:mark)?\.[^.]+$/i.test(name)
  ) {
    return classified("Testing", "Benchmark");
  }

  if (
    inDirectory("__tests__", "tests", "test", "e2e", "cypress") ||
    /(?:^|[._-])(?:test|spec|e2e)\.[^.]+$/i.test(name)
  ) {
    return classified(
      "Testing",
      inDirectory("e2e", "cypress") || /\.e2e\./i.test(name)
        ? "End-to-end test"
        : "Automated test",
    );
  }

  const metadataRole = metadataRoles[lowerName.split(".")[0]];
  if (
    inApp &&
    metadataRole &&
    /^(?:sitemap|robots|manifest|opengraph-image|twitter-image|icon|apple-icon|favicon)(?:\.[^.]+)?$/i.test(
      name.replace(
        /\.(?:[jt]sx?|mdx|json|xml|txt|png|jpg|jpeg|webp|ico)$/i,
        "",
      ),
    )
  ) {
    return classified("Routing", metadataRole);
  }

  if (
    isSource &&
    /^(?:proxy|middleware)\.[jt]s$/i.test(name) &&
    /^(?:(?:(?:apps|packages)\/[^/]+\/)?(?:src\/)?)(?:proxy|middleware)\.[jt]s$/i.test(
      file.path,
    )
  ) {
    return classified(
      "API & Integration",
      lowerStem === "proxy" ? "Request proxy" : "Legacy middleware",
    );
  }

  if (inApp && isSource && lowerStem === "route")
    return classified("API & Integration", "App Router HTTP handler");
  if (inPages && isSource && pages[1].startsWith("api/"))
    return classified("API & Integration", "Pages Router API handler");

  if (inApp && isRouteFile) {
    if (lowerStem === "layout")
      return classified(
        "Routing",
        appSegments.length ? "Nested layout" : "Root layout",
      );
    if (lowerStem === "template") return classified("Routing", "Template");
    if (lowerStem === "page") return classified("Routing", "App Router page");
    const boundaries: Partial<Record<string, FileRolesByCategory["Routing"]>> = {
      loading: "Loading boundary",
      error: "Error boundary",
      "global-error": "Global error boundary",
      "not-found": "Not-found boundary",
      default: "Parallel route fallback",
    };
    if (boundaries[lowerStem])
      return classified("Routing", boundaries[lowerStem]!);
  }

  if (inPages && isRouteFile) {
    if (lowerStem === "_app")
      return classified("Routing", "Pages Router app shell");
    if (lowerStem === "_document")
      return classified("Routing", "Pages Router document shell");
    if (!lowerStem.startsWith("_") && !["404", "500"].includes(lowerStem)) {
      return classified("Routing", "Pages Router page");
    }
  }

  if (/\.d\.[cm]?ts$/i.test(name))
    return classified("Data", "Ambient type declaration");
  if (/\.(?:vue|svelte)$/i.test(name)) return classified("UI", "UI component");

  if (/\.(?:css|scss|sass|less)$/i.test(name)) {
    return classified(
      "UI",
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
    return classified("Data", "Localization catalog");
  }

  if (/\.sql$/i.test(name))
    return classified(
      "Data",
      inDirectory("migrations", "migration")
        ? "SQL migration"
        : "SQL schema or query",
    );
  if (/\.prisma$/i.test(name)) return classified("Data", "ORM schema");
  if (/^(?:prisma|drizzle|typeorm|sequelize|knex)\.config\./i.test(name))
    return classified("Data", "ORM configuration");

  if (
    /^(?:dockerfile|containerfile)(?:\.[^.]+)?$/i.test(name) ||
    /^(?:docker-compose|compose)\.[^.]+$/i.test(name)
  )
    return classified("Configuration", "Container configuration");
  if (
    /^\.github\/workflows\//i.test(file.path) ||
    /^\.gitlab-ci\.yml$/i.test(file.path)
  )
    return classified("Configuration", "CI workflow");
  if (
    /^(?:vercel|netlify|fly|render|wrangler)\.(?:jsonc?|toml|ya?ml)$/i.test(
      name,
    ) ||
    /\.(?:tf|tfvars)$/i.test(name)
  )
    return classified("Configuration", "Deployment configuration");

  if (configurationFile.test(lowerName) || !isSource && inDirectory("config", "configs")) return classified("Configuration", "Project configuration");
  if (!isSource && inDirectory("infra", "infrastructure", "terraform")) return classified("Configuration", "Deployment configuration");
  if (/\.(?:json|jsonc|json5)$/i.test(name)) {
    if (/^(?:schema|.*\.schema)\.json$/i.test(name) || inDirectory("schemas")) return classified("Data", "JSON schema");
    return classified("Data", "JSON data");
  }
  if (/\.(?:ya?ml|toml|csv|tsv)$/i.test(name)) return classified("Data", "Structured data");

  const sourceRole = sourceRolesForFile(evidence)[0];
  if (isSource && sourceRole) return classified(sourceRole.category, sourceRole.role);

  if (isSource && inDirectory("types", "typings", "interfaces") && !evidence?.analyzed)
    return classified("Data", "Type contract");
  if (isSource && (inDirectory("schemas", "validators") || /(?:\.schema|Schema)$/.test(stem)))
    return classified("Data", "Validation schema");
  if (isSource && inDirectory("db", "database", "prisma") && /^(?:schema|models?|migration[s]?)\./i.test(name))
    return classified("Data", /migration/i.test(name) ? "Database migration" : "Database schema");

  if (!evidence?.analyzed && /Context\.[jt]sx?$/i.test(name))
    return classified("Application Logic", "React context");
  if (!evidence?.analyzed && /Provider\.[jt]sx?$/i.test(name))
    return classified("Application Logic", "React provider");
  if (
    isSource &&
    (inDirectory("stores", "store") || /Store\.[jt]sx?$/i.test(name))
  )
    return classified("Application Logic", "Store");
  if (
    isSource &&
    (inDirectory("reducers", "reducer") || /Reducer\.[jt]sx?$/i.test(name))
  )
    return classified("Application Logic", "Reducer");

  if (inDirectory("infra", "infrastructure", "terraform"))
    return classified("Configuration", "Deployment configuration");
  if (inDirectory("config", "configs")) {
    return classified("Configuration", "Project configuration");
  }

  if (
    isSource && !evidence?.analyzed &&
    (inDirectory("hooks") || /^use[A-Z0-9]/.test(stem) || /\.hook$/i.test(stem))
  ) {
    return classified("Application Logic", "React hook");
  }

  if (isSource && !evidence?.analyzed && /\.(?:tsx|jsx)$/i.test(name) &&
      (inDirectory("navigation", "nav") || /^(?:NavBar|Navbar|Navigation|Sidebar|Breadcrumbs|Pagination)$/.test(stem)))
    return classified("UI", "Navigation component");
  if (isRouteFile && !evidence?.analyzed && (inDirectory("layouts") || /Layout$/.test(stem)))
    return classified("UI", "UI layout");
  if (isRouteFile && !evidence?.analyzed && (inDirectory("components", "ui") ||
      /\.(?:tsx|jsx)$/i.test(name) && /^[A-Z]/.test(stem))) return classified("UI", "UI component");

  if (isSource && (inDirectory("auth", "authentication") || /^(?:auth|authentication|session)(?:Service)?$/i.test(stem)))
    return classified("API & Integration", "Authentication service");
  if (isSource && (/^(?:prisma|supabase|db|database)(?:Client)?$/i.test(stem) ||
      inDirectory("db", "database") && /client/i.test(stem))) return classified("Data", "Database client");
  if (isSource && inDirectory("workers", "worker")) return classified("Background Processing", "Worker");
  if (isSource && inDirectory("jobs", "cron", "schedulers")) return classified("Background Processing", "Scheduled job");
  if (isSource && inDirectory("consumers")) return classified("Background Processing", "Event consumer");
  if (isSource && inDirectory("use-cases", "usecases")) return classified("Business Logic", "Use case");
  if (isSource && inDirectory("domain", "business", "rules", "calculations")) return classified("Business Logic", "Domain rule");
  if (isSource && (inDirectory("controllers") || /\.controller$/i.test(stem))) return classified("API & Integration", "API handler");

  if (
    isSource &&
    (inDirectory("services", "service", "clients", "client", "api") ||
      /(?:\.service|\.client|Service|Client)$/.test(stem) ||
      /^(?:fetch|request)[A-Z]/.test(stem))
  ) {
    return classified("API & Integration", "Service or client");
  }

  if (
    isSource &&
    (inDirectory("utils", "util", "utilities", "helpers", "helper", "lib") ||
      /(?:\.util|\.helper|Util|Helper)$/.test(stem))
  ) {
    return classified("Application Logic", "Utility module");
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
    UI: 0,
    Routing: 0,
    "Application Logic": 0,
    "Business Logic": 0,
    Data: 0,
    "API & Integration": 0,
    "Background Processing": 0,
    Configuration: 0,
    Testing: 0,
    Assets: 0,
    Content: 0,
    Other: 0,
  };

  const paths = new Set<string>();
  const files = tree.items
    .filter((item) => {
      if (item.type !== "file" || paths.has(item.path)) return false;
      paths.add(item.path);
      return true;
    })
    .map((file) => {
      const evidence = sourceEvidence.get(file.path);
      const classification = roleForFile(file, evidence);
      const secondaryRoles = secondaryRolesForFile(classification, evidence);
      counts[classification.category] += 1;
      return { ...file, ...classification, format: formatForFile(file.path),
        ...(secondaryRoles.length ? { secondaryRoles } : {}),
      };
    });

  return { files, counts };
}
