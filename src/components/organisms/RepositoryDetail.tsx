import { OverviewTitle } from "@/components/atoms/OverviewTitle";
import { OverviewEntryPoints } from "@/components/molecules/OverviewEntryPoints";
import { OverviewExternalServices } from "@/components/molecules/OverviewExternalServices";
import { OverviewTechStack } from "@/components/molecules/OverviewTechStack";
import type { ExternalService, RepositoryEntryPoint, RepositoryTree, TechStack } from "@/types/repository";

interface RepositoryDetailProps {
  tree: RepositoryTree;
  techStack: TechStack;
  entryPoints: RepositoryEntryPoint[];
  externalServices: ExternalService[];
}

export function RepositoryDetail({ tree, techStack, entryPoints, externalServices }: RepositoryDetailProps) {
  const files = tree.items.filter((item) => item.type === "file").length;
  const folders = tree.items.filter((item) => item.type === "directory").length;

  return (
    <section aria-label="Repository details" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-2 border border-stroke-primary bg-background-primary">
      <OverviewTechStack techStack={techStack} />
      <OverviewTitle title="Files" value={files} />
      <OverviewTitle title="Folders" value={folders} />
      <OverviewEntryPoints entryPoints={entryPoints} />
      <OverviewExternalServices services={externalServices} />
    </section>
  );
}
