"use client";

import { useState } from "react";
import { OverviewTitle } from "@/components/atoms/OverviewTitle";
import type { RepositoryEntryPoint } from "@/types/repository";

export function OverviewEntryPoints({ entryPoints }: { entryPoints: RepositoryEntryPoint[] }) {
  const [expandedPath, setExpandedPath] = useState<string | null>(null);

  return (
    <OverviewTitle
      title="Entry points"
      fullWidth
      value={entryPoints.length > 0 ? (
        <div className="flex w-full flex-col gap-2">
          {entryPoints.map((entry) => {
            const expanded = expandedPath === entry.path;
            return (
              <div key={entry.path} className={`flex w-full min-w-0 flex-col px-0.5 ${expanded ? "gap-1 bg-background-interactive-hover text-text-on-accent" : ""}`}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setExpandedPath(expanded ? null : entry.path)}
                  className="flex w-full min-w-0 items-center gap-2 text-left cursor-pointer"
                >
                  <span aria-hidden="true" className="material-icons shrink-0 text-[20px]!">
                    {expanded ? "arrow_drop_down" : "arrow_right"}
                  </span>
                  <span className="min-w-0 break-all">{entry.path}</span>
                </button>
                {expanded && (
                  <div className="w-full min-w-0 break-all">
                    {`{ "type": ${JSON.stringify(entry.type)}, "route": ${JSON.stringify(entry.route)} }`}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : "-"}
    />
  );
}
