import type { RepositoryInputState } from "@/types/repository";

export function handleClear(): RepositoryInputState {
  return { status: "idle", url: "" };
}

export function handleError(url: string, cause: unknown): RepositoryInputState {
  console.error("Could not fetch the repository and file tree:", cause);
  return {
    status: "error",
    url,
    error: cause instanceof Error ? cause.message : String(cause),
  };
}
