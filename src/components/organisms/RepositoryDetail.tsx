import { OverviewCodebase } from "@/components/molecules/OverviewCodebase";
import { OverviewEntryPoints } from "@/components/molecules/OverviewEntryPoints";
import { OverviewExternalServices } from "@/components/molecules/OverviewExternalServices";
import { OverviewTechStack } from "@/components/molecules/OverviewTechStack";
import type { RepositoryTree, TechStack } from "@/types/repository";

interface RepositoryDetailProps {
  tree: RepositoryTree;
  techStack: TechStack;
}

export function RepositoryDetail({ tree, techStack }: RepositoryDetailProps) {
  return (
    <section aria-label="Repository details" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-2 border border-stroke-primary bg-background-primary">
      <OverviewTechStack techStack={techStack} />
      <OverviewCodebase tree={tree} />
      <OverviewEntryPoints tree={tree} />
      <OverviewExternalServices />
    </section>
  );
}
