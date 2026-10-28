import type { RepositoryData } from "@/types/repository";

interface RepositoryOverviewProps {
  repository: RepositoryData;
}

export function RepositoryOverview({ repository }: RepositoryOverviewProps) {
  return (
    <section aria-label="Repository overview" className="text-crim-500">
      <h2 className="font-h7 break-words">{repository.fullName}</h2>
      {repository.description && (
        <p className="font-h8 mt-2 break-words">{repository.description}</p>
      )}
    </section>
  );
}
