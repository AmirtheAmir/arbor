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
  /^(?:package(?:-lock)?\.json|pnpm-(?:lock|workspace)\.yaml|yarn\.lock|bun\.lockb?|[jt]sconfig(?:\.[^.]+)?\.json|(?:next|vite|vitest|jest|playwright|cypress|tailwind|postcss|eslint|prettier|babel|webpack|rollup)\.config\.[^.]+|\.eslintrc(?:\.[^.]+)?|\.prettierrc(?:\.[^.]+)?|\.env(?:\.[^.]+)?|\.(?:gitignore|gitattributes|gitmodules|npmrc|editorconfig)|dockerfile|docker-compose\.[^.]+|(?:components|turbo|nx|biome)\.json)$/i;
const metadataNames = new Set([
  "sitemap", "robots", "manifest", "opengraph-image", "twitter-image", "icon", "apple-icon", "favicon",
]);

type FileClassification = Pick<ClassifiedRepositoryFile, "category" | "routeConventions">;

function formatForFile(path: string): string {
  const name = path.split("/").at(-1) ?? path;
  return /\.[^.]+$/.exec(name)?.[0].toLowerCase() ?? name.toLowerCase();
}

/**
 * Assigns a category to a file using tree and optional source clues.
 * Priority: generated/test boundaries, exact framework and format conventions,
 * source behavior, specific filename/path hints, then broad directory hints.
 */
function classifyFile(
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
  const classified = (category: FileCategory): FileClassification => ({
    category,
    ...(routeConventions.length ? { routeConventions } : {}),
  });

  if (inDirectory("node_modules", "vendor", "vendored")) {
    return classified("Other");
  }
  if (inDirectory("dist", "build", ".next", "out", "coverage")) {
    return classified("Other");
  }
  if (
    inDirectory("generated", "__generated__", "gen") ||
    /(?:\.generated\.|\.g\.|\.gen\.)/i.test(name)
  ) {
    if (/(?:\.d\.ts$|types?\.)/i.test(name))
      return classified("Data");
    if (/(?:client|api)/i.test(name))
      return classified("API & Integration");
    return classified("Other");
  }

  if (/(?:^|\/)(?:__snapshots__\/|[^/]+\.snap(?:shot)?$)/i.test(file.path)) {
    return classified("Testing");
  }
  if (
    inDirectory("fixtures", "__fixtures__") ||
    /(?:^|[._-])fixture\.[^.]+$/i.test(name)
  ) {
    return classified("Testing");
  }
  if (
    inDirectory("mocks", "__mocks__") ||
    /(?:^|[._-])mock\.[^.]+$/i.test(name)
  ) {
    return classified("Testing");
  }
  if (
    inDirectory("benchmarks", "benchmark") ||
    /(?:^|[._-])bench(?:mark)?\.[^.]+$/i.test(name)
  ) {
    return classified("Testing");
  }

  if (
    inDirectory("__tests__", "tests", "test", "e2e", "cypress") ||
    /(?:^|[._-])(?:test|spec|e2e)\.[^.]+$/i.test(name)
  ) {
    return classified("Testing");
  }

  const isMetadata = metadataNames.has(lowerName.split(".")[0]);
  if (
    inApp &&
    isMetadata &&
    /^(?:sitemap|robots|manifest|opengraph-image|twitter-image|icon|apple-icon|favicon)(?:\.[^.]+)?$/i.test(
      name.replace(
        /\.(?:[jt]sx?|mdx|json|xml|txt|png|jpg|jpeg|webp|ico)$/i,
        "",
      ),
    )
  ) {
    return classified("Routing");
  }

  if (
    isSource &&
    /^(?:proxy|middleware)\.[jt]s$/i.test(name) &&
    /^(?:(?:(?:apps|packages)\/[^/]+\/)?(?:src\/)?)(?:proxy|middleware)\.[jt]s$/i.test(
      file.path,
    )
  ) {
    return classified("API & Integration");
  }

  if (inApp && isSource && lowerStem === "route")
    return classified("API & Integration");
  if (inPages && isSource && pages[1].startsWith("api/"))
    return classified("API & Integration");

  if (inApp && isRouteFile) {
    if (lowerStem === "layout")
      return classified("Routing");
    if (lowerStem === "template") return classified("Routing");
    if (lowerStem === "page") return classified("Routing");
    if (["loading", "error", "global-error", "not-found", "default"].includes(lowerStem))
      return classified("Routing");
  }

  if (inPages && isRouteFile) {
    if (lowerStem === "_app")
      return classified("Routing");
    if (lowerStem === "_document")
      return classified("Routing");
    if (!lowerStem.startsWith("_") && !["404", "500"].includes(lowerStem)) {
      return classified("Routing");
    }
  }

  if (/\.d\.[cm]?ts$/i.test(name))
    return classified("Data");
  if (/\.(?:vue|svelte)$/i.test(name)) return classified("UI");

  if (/\.(?:css|scss|sass|less)$/i.test(name)) {
    return classified("UI");
  }

  if (/\.(?:svg|png|jpe?g|gif|webp|avif|ico|bmp)$/i.test(name))
    return classified("Assets");
  if (/\.(?:woff2?|ttf|otf|eot)$/i.test(name))
    return classified("Assets");
  if (/\.(?:mp3|wav|ogg|flac|aac|m4a)$/i.test(name))
    return classified("Assets");
  if (/\.(?:mp4|webm|mov|avi|mkv)$/i.test(name))
    return classified("Assets");

  if (/\.(?:md|mdx)$/i.test(name))
    return classified("Content");
  if (
    (inDirectory("locales", "locale", "i18n", "translations", "messages") ||
      /(?:^|[._-])(?:locale|translations|messages)\./i.test(name)) &&
    /\.(?:json|ya?ml|[jt]s)$/i.test(name)
  ) {
    return classified("Data");
  }

  if (/\.sql$/i.test(name))
    return classified("Data");
  if (/\.prisma$/i.test(name)) return classified("Data");
  if (/^(?:prisma|drizzle|typeorm|sequelize|knex)\.config\./i.test(name))
    return classified("Data");

  if (
    /^(?:dockerfile|containerfile)(?:\.[^.]+)?$/i.test(name) ||
    /^(?:docker-compose|compose)\.[^.]+$/i.test(name)
  )
    return classified("Configuration");
  if (
    /^\.github\/workflows\//i.test(file.path) ||
    /^\.gitlab-ci\.yml$/i.test(file.path)
  )
    return classified("Configuration");
  if (
    /^(?:vercel|netlify|fly|render|wrangler)\.(?:jsonc?|toml|ya?ml)$/i.test(
      name,
    ) ||
    /\.(?:tf|tfvars)$/i.test(name)
  )
    return classified("Configuration");

  if (configurationFile.test(lowerName) || !isSource && inDirectory("config", "configs")) return classified("Configuration");
  if (!isSource && inDirectory("infra", "infrastructure", "terraform")) return classified("Configuration");
  if (/\.(?:json|jsonc|json5)$/i.test(name)) return classified("Data");
  if (/\.(?:ya?ml|toml|csv|tsv)$/i.test(name)) return classified("Data");

  if (isSource && evidence?.category) return classified(evidence.category);

  if (isSource && inDirectory("types", "typings", "interfaces") && !evidence?.analyzed)
    return classified("Data");
  if (isSource && (inDirectory("schemas", "validators") || /(?:\.schema|Schema)$/.test(stem)))
    return classified("Data");
  if (isSource && inDirectory("db", "database", "prisma") && /^(?:schema|models?|migration[s]?)\./i.test(name))
    return classified("Data");

  if (!evidence?.analyzed && /Context\.[jt]sx?$/i.test(name))
    return classified("Application Logic");
  if (!evidence?.analyzed && /Provider\.[jt]sx?$/i.test(name))
    return classified("Application Logic");
  if (
    isSource &&
    (inDirectory("stores", "store") || /Store\.[jt]sx?$/i.test(name))
  )
    return classified("Application Logic");
  if (
    isSource &&
    (inDirectory("reducers", "reducer") || /Reducer\.[jt]sx?$/i.test(name))
  )
    return classified("Application Logic");

  if (inDirectory("infra", "infrastructure", "terraform"))
    return classified("Configuration");
  if (inDirectory("config", "configs")) {
    return classified("Configuration");
  }

  if (
    isSource && !evidence?.analyzed &&
    (inDirectory("hooks") || /^use[A-Z0-9]/.test(stem) || /\.hook$/i.test(stem))
  ) {
    return classified("Application Logic");
  }

  if (isSource && !evidence?.analyzed && /\.(?:tsx|jsx)$/i.test(name) &&
      (inDirectory("navigation", "nav") || /^(?:NavBar|Navbar|Navigation|Sidebar|Breadcrumbs|Pagination)$/.test(stem)))
    return classified("UI");
  if (isRouteFile && !evidence?.analyzed && (inDirectory("layouts") || /Layout$/.test(stem)))
    return classified("UI");
  if (isRouteFile && !evidence?.analyzed && (inDirectory("components", "ui") ||
      /\.(?:tsx|jsx)$/i.test(name) && /^[A-Z]/.test(stem))) return classified("UI");

  if (isSource && (inDirectory("auth", "authentication") || /^(?:auth|authentication|session)(?:Service)?$/i.test(stem)))
    return classified("API & Integration");
  if (isSource && (/^(?:prisma|supabase|db|database)(?:Client)?$/i.test(stem) ||
      inDirectory("db", "database") && /client/i.test(stem))) return classified("Data");
  if (isSource && inDirectory("workers", "worker")) return classified("Background Processing");
  if (isSource && inDirectory("jobs", "cron", "schedulers")) return classified("Background Processing");
  if (isSource && inDirectory("consumers")) return classified("Background Processing");
  if (isSource && inDirectory("use-cases", "usecases")) return classified("Business Logic");
  if (isSource && inDirectory("domain", "business", "rules", "calculations")) return classified("Business Logic");
  if (isSource && (inDirectory("controllers") || /\.controller$/i.test(stem))) return classified("API & Integration");

  if (
    isSource &&
    (inDirectory("services", "service", "clients", "client", "api") ||
      /(?:\.service|\.client|Service|Client)$/.test(stem) ||
      /^(?:fetch|request)[A-Z]/.test(stem))
  ) {
    return classified("API & Integration");
  }

  if (
    isSource &&
    (inDirectory("utils", "util", "utilities", "helpers", "helper", "lib") ||
      /(?:\.util|\.helper|Util|Helper)$/.test(stem))
  ) {
    return classified("Application Logic");
  }

  return classified("Other");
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
      const classification = classifyFile(file, evidence);
      counts[classification.category] += 1;
      return { ...file, ...classification, format: formatForFile(file.path) };
    });

  return { files, counts };
}
