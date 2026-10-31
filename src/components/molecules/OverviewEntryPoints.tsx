import { OverviewTitle } from "@/components/atoms/OverviewTitle";
import type { RepositoryTree } from "@/types/repository";

const ENTRY_POINT_PATHS = new Set([
  "src/app/page.tsx",
  "src/app/page.jsx",
  "src/app/layout.tsx",
  "src/app/layout.jsx",
  "app/page.tsx",
  "app/page.jsx",
  "app/layout.tsx",
  "app/layout.jsx",
  "src/main.tsx",
  "src/main.jsx",
  "src/index.tsx",
  "src/index.jsx",
]);

export function OverviewEntryPoints({ tree }: { tree: RepositoryTree }) {
  const entryPoints = tree.items.filter(
    (item) => item.type === "file" && ENTRY_POINT_PATHS.has(item.path),
  );

  return (
    <OverviewTitle
      title="Entry points"
      value={
        entryPoints.length > 0 ? (
          <div className="flex flex-col gap-2">
            {entryPoints.map((item) => (
              <div key={item.path} className="flex min-w-0 items-start gap-2">
                <span aria-hidden="true" className="material-icons shrink-0">arrow_right</span>
                <span className="min-w-0 break-all">{item.path}</span>
              </div>
            ))}
          </div>
        ) : (
          "-"
        )
      }
    />
  );
}
