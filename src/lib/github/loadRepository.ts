import { fetchRepository } from "@/lib/github/fetchRepository";
import { fetchRepositoryTree } from "@/lib/github/fetchRepositoryTree";
import type { LoadedRepository } from "@/types/repository";

export async function loadRepository(owner: string, name: string): Promise<LoadedRepository> {
  const repository = await fetchRepository(owner, name);
  const tree = await fetchRepositoryTree(repository);

  console.log("Arbor repository file tree:", tree);
  return { repository, tree };
}
