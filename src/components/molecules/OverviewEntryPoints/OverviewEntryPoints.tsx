"use client";

import { useId, useRef, useState } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { OverviewTitle } from "@/components/atoms/OverviewTitle";
import type { RepositoryEntryPoint } from "@/types/repository";
import { soundManager } from "@/lib/audio/soundManager";

gsap.registerPlugin(useGSAP);

function EntryPointItem({ entry, expanded, onToggle }: {
  entry: RepositoryEntryPoint;
  expanded: boolean;
  onToggle: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const details = useRef<HTMLDivElement>(null);
  const detailsId = useId();

  useGSAP(() => {
    const element = details.current;
    if (!element) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gsap.to(element, {
      height: expanded ? "auto" : 0,
      opacity: expanded ? 1 : 0,
      duration: reducedMotion ? 0 : 0.3,
      ease: expanded ? "power2.out" : "power2.inOut",
      overwrite: true,
      onComplete: () => {
        if (expanded) element.style.height = "auto";
      },
    });
  }, { dependencies: [expanded], scope: container });

  return (
    <div
      ref={container}
      className={`w-full min-w-0 border p-0.5 bg-background-base ${
        expanded ? "border-background-interactive-hover" : "border-background-base"
      }`}
    >
      <div
        className={`flex w-full min-w-0 flex-col ${
          expanded ? "bg-background-interactive-hover text-text-on-accent" : "bg-background-base"
        }`}
      >
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => { soundManager.play("nodes"); onToggle(); }}
          className="flex w-full min-w-0 items-center m-0.5 gap-2 text-left cursor-pointer"
        >
          <span aria-hidden="true" className="material-icons shrink-0 text-[20px]!">
            {expanded ? "arrow_drop_down" : "arrow_right"}
          </span>
          <span className="min-w-0 break-all">{entry.path}</span>
        </button>
        <div
          ref={details}
          id={detailsId}
          aria-hidden={!expanded}
          inert={!expanded}
          className="w-full min-w-0 overflow-hidden"
          style={{ height: 0, opacity: 0 }}
        >
          <div className="w-full min-w-0 break-all pt-1">
            {`{ "type": ${JSON.stringify(entry.type)}, "route": ${JSON.stringify(entry.route)} }`}
          </div>
        </div>
      </div>
    </div>
  );
}

export function OverviewEntryPoints({
  entryPoints,
}: {
  entryPoints: RepositoryEntryPoint[];
}) {
  const [expandedPath, setExpandedPath] = useState<string | null>(null);

  return (
    <OverviewTitle
      title="Entry points"
      fullWidth
      value={
        entryPoints.length > 0 ? (
          <div className="flex w-full flex-col gap-2">
            {entryPoints.map((entry) => (
              <EntryPointItem
                key={entry.path}
                entry={entry}
                expanded={expandedPath === entry.path}
                onToggle={() => setExpandedPath((current) => current === entry.path ? null : entry.path)}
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
