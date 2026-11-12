import type { Technology } from "@/types/repository";

interface TechStackItemProps {
  technology: Technology;
  last: boolean;
}

export function TechStackItem({ technology, last }: TechStackItemProps) {
  return (
    <span className="inline-flex items-center gap-3 whitespace-nowrap">
      {technology.name}
      {!last && <span aria-hidden="true" className="text-stroke-primary">
        |
      </span>}
    </span>
  );
}
