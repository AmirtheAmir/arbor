import { OverviewTitle } from "@/components/atoms/OverviewTitle";
import { OverviewEntryPoints } from "@/components/molecules/OverviewEntryPoints/OverviewEntryPoints";
import { OverviewExternalServices } from "@/components/molecules/OverviewExternalServices/OverviewExternalServices";
import { OverviewTechStack } from "@/components/molecules/OverviewTechStack/OverviewTechStack";
import type { ExternalService, RepositoryEntryPoint, RepositoryTree, TechStack } from "@/types/repository";
import styles from "./RepositoryDetail.module.css";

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
    <section aria-label="Repository details" className={`flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2 border border-stroke-subtle bg-background-base ${styles.scrollArea}`}>
      <OverviewTechStack techStack={techStack} />
      <OverviewTitle title="Files" value={files} />
      <OverviewTitle title="Folders" value={folders} />
      <OverviewEntryPoints entryPoints={entryPoints} />
      <OverviewExternalServices services={externalServices} />
    </section>
  );
}
