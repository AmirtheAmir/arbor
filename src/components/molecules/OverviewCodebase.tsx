import { OverviewTitle } from "@/components/atoms/OverviewTitle";
import type { RepositoryTree } from "@/types/repository";

interface OverviewCodebaseProps {
  tree: RepositoryTree;
}

export function OverviewCodebase({ tree }: OverviewCodebaseProps) {
  const files = tree.items.filter((item) => item.type === "file").length;
  const folders = tree.items.filter((item) => item.type === "directory").length;

  return (
    <div className="flex flex-col gap-4">
      <OverviewTitle title="Files" value={files} />
      <OverviewTitle title="Folders" value={folders} />
    </div>
  );
}
