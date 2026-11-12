import { OverviewTitle } from "@/components/atoms/OverviewTitle";
import { TechStackItem } from "@/components/atoms/TechStackItem";
import type { TechStack } from "@/types/repository";

export function OverviewTechStack({ techStack }: { techStack: TechStack }) {
  const { technologies } = techStack;

  return (
    <OverviewTitle
      title="Tech stack"
      value={
        technologies.length > 0 ? (
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {technologies.map((technology, index) => (
              <TechStackItem
                key={technology.name}
                technology={technology}
                last={index === technologies.length - 1}
              />
            ))}
          </div>
        ) : (
          "-"
        )
      }
    />
  );
}
