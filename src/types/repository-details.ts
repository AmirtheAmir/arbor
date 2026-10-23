// The repository details shown on the page.
export type RepositoryInfo = {
  name: string;
  owner: string;
  description: string | null;
  lang: string | null;
  defaultBranch: string;
  stars: number;
  url: string;
};
