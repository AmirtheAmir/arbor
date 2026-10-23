// One file or folder in a repository's file tree.
export type RepositoryFile = {
  path: string;
  type: "file" | "folder" | "submodule";
  size: number | null;
};
