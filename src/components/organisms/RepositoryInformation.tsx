import { OverviewTitle } from "@/components/atoms/OverviewTitle";
import type { RepositoryData } from "@/types/repository";

export function RepositoryInformation({ repository }: { repository: RepositoryData }) {
  const owner = repository.owner.replace(/^./, (letter) => letter.toUpperCase());
  const name = repository.name.replace(/^./, (letter) => letter.toUpperCase());

  return (
    <section aria-label="Repository information" className="flex flex-col gap-4 p-2 border border-stroke-primary bg-background-primary">
      <OverviewTitle title="Owner" value={owner} />
      <OverviewTitle title="Name" value={name} />
      <OverviewTitle title="Branch" value={repository.defaultBranch} badge={repository.visibility} />
    </section>
  );
}
