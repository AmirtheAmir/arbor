import { OverviewTitle } from "@/components/atoms/OverviewTitle";
import { OverviewName } from "@/components/molecules/OverviewName";
import type { RepositoryData } from "@/types/repository";

export function RepositoryInformation({ repository }: { repository: RepositoryData }) {
  return (
    <section aria-label="Repository information" className="flex flex-col gap-4 p-2 border border-stroke-primary bg-background-primary">
      <OverviewName repository={repository} />
      <OverviewTitle title="Branch" value={repository.defaultBranch} badge={repository.visibility} />
    </section>
  );
}
