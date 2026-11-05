import { RepositoryDetail } from "@/components/organisms/RepositoryDetail/RepositoryDetail";
import { RepositoryInformation } from "@/components/organisms/RepositoryInformation/RepositoryInformation";
import type { LoadedRepository } from "@/types/repository";

interface RepositoryOverviewProps {
  loadedRepository: LoadedRepository;
}

export function RepositoryOverview({ loadedRepository }: RepositoryOverviewProps) {
  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-3">
      <RepositoryInformation repository={loadedRepository.repository} />
      <RepositoryDetail
        tree={loadedRepository.tree}
        techStack={loadedRepository.techStack}
        entryPoints={loadedRepository.entryPoints}
        externalServices={loadedRepository.externalServices}
      />
    </div>
  );
}
