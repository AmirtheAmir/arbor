import { RepositoryInput } from "@/components/organisms/RepositoryInput";
import { RepositoryOverview } from "@/components/organisms/RepositoryOverview";

export function Repository() {
  return (
    <div className="w-24">
      <RepositoryInput />
      <RepositoryOverview />
    </div>
  );
}
