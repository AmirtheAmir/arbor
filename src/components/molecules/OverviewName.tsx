import { OverviewTitle } from "@/components/atoms/OverviewTitle";
import type { RepositoryData } from "@/types/repository";

export function OverviewName({ repository }: { repository: RepositoryData }) {
  const owner = repository.owner.replace(/^./, (letter) => letter.toUpperCase());
  const name = repository.name.replace(/^./, (letter) => letter.toUpperCase());

  return (
    <div className="flex flex-col gap-4">
      <OverviewTitle title="Owner" value={owner} />
      <OverviewTitle title="Name" value={name} />
    </div>
  );
}
