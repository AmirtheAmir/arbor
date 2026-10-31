import { analyzeModuleRelationships } from "@/lib/analysis/analyzeModuleRelationships";
import { fetchRepositoryFile } from "@/lib/github/fetchRepositoryFile";
import type { ModuleAliasConfig, ModuleSourceFile } from "@/types/moduleRelationships";
import type { RepositoryTree, RepositoryTreeItem } from "@/types/repository";

const SOURCE_EXTENSION = /\.(?:[cm]?[jt]s|[jt]sx)$/i;
const FETCH_BATCH_SIZE = 8;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isTreeItem(value: unknown): value is RepositoryTreeItem {
  return isRecord(value) &&
    typeof value.name === "string" &&
    typeof value.path === "string" &&
    typeof value.sha === "string" &&
    (value.type === "file" || value.type === "directory");
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  if (
    !isRecord(body) ||
    !isRecord(body.repository) ||
    typeof body.repository.owner !== "string" ||
    typeof body.repository.name !== "string" ||
    !isRecord(body.tree) ||
    typeof body.tree.sha !== "string" ||
    !Array.isArray(body.tree.items) ||
    !body.tree.items.every(isTreeItem)
  ) {
    return Response.json({ error: "Invalid repository or file tree." }, { status: 400 });
  }

  const repository = { owner: body.repository.owner, name: body.repository.name };
  const tree = body.tree as unknown as RepositoryTree;
  const sourceItems = tree.items.filter(
    (item) => item.type === "file" && SOURCE_EXTENSION.test(item.path),
  );

  try {
    const sourceFiles: ModuleSourceFile[] = [];
    for (let start = 0; start < sourceItems.length; start += FETCH_BATCH_SIZE) {
      const batch = await Promise.all(sourceItems.slice(start, start + FETCH_BATCH_SIZE).map(
        async (file) => ({ path: file.path, content: await fetchRepositoryFile(repository, file) }),
      ));
      sourceFiles.push(...batch);
    }

    const configFile = tree.items.find(
      (item) => item.type === "file" && item.path === "tsconfig.json",
    ) ?? tree.items.find(
      (item) => item.type === "file" && item.path === "jsconfig.json",
    );
    const config: ModuleAliasConfig | undefined = configFile
      ? { path: configFile.path, content: await fetchRepositoryFile(repository, configFile) }
      : undefined;

    const result = analyzeModuleRelationships(
      sourceFiles,
      tree.items.filter((item) => item.type === "file").map((item) => item.path),
      config,
    );
    return Response.json(result);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Module analysis failed." },
      { status: 502 },
    );
  }
}
