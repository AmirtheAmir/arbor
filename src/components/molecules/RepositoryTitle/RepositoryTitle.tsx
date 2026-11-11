"use client";

import { useCallback, useRef, useState } from "react";
import { Tooltip, type TooltipRootActions } from "@base-ui/react/tooltip";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

function WarningMessage({ open, onExited }: { open: boolean; onExited: () => void }) {
  const popup = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gsap.to(popup.current, {
      autoAlpha: open ? 1 : 0,
      x: open ? 0 : -4,
      duration: reducedMotion ? 0 : 0.2,
      ease: open ? "power2.out" : "power2.inOut",
      overwrite: true,
      onComplete: open ? undefined : onExited,
    });
  }, { dependencies: [open, onExited], scope: popup });

  return (
    <div
      ref={popup}
      className="w-54.5 max-w-[calc(100vw-16px)] bg-background-interactive-base px-2 py-1 font-h9 text-text-accent"
      style={{ opacity: 0, visibility: "hidden", transform: "translateX(-4px) translateY(-8px)" }}
    >
      Arbor currently supports PUBLIC<br />Next.js repos only.
    </div>
  );
}

export function RepositoryTitle() {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const icon = useRef<HTMLSpanElement>(null);
  const actions = useRef<TooltipRootActions | null>(null);
  const handleExited = useCallback(() => { actions.current?.unmount(); }, []);

  useGSAP(() => {
    const element = icon.current;
    if (!element) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const color = getComputedStyle(element).getPropertyValue(open ? "--color-text-accent" : "--color-text-tertiary").trim();
    gsap.to(element, {
      color,
      duration: reducedMotion ? 0 : 0.2,
      ease: open ? "power2.out" : "power2.inOut",
      overwrite: true,
    });
  }, { dependencies: [open], scope: container });

  return (
    <div ref={container} className="flex shrink-0 items-center gap-3">
      <h1 className="shrink-0 font-h1 uppercase text-text-primary">Arbor</h1>
      <Tooltip.Provider delay={0} closeDelay={100}>
        <Tooltip.Root
          open={open}
          actionsRef={actions}
          onOpenChange={(nextOpen, eventDetails) => {
            if (!nextOpen) eventDetails.preventUnmountOnClose();
            setOpen(nextOpen);
          }}
        >
          <Tooltip.Trigger
            type="button"
            aria-label="Repository support information"
            closeOnClick={false}
            className="inline-flex h-4.5 w-4.5 shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-text-tertiary"
          >
            <span ref={icon} aria-hidden="true" className="material-icons text-[18px]! leading-none">warning</span>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Positioner side="right" align="start" sideOffset={8} alignOffset={-4} className="z-50">
              <Tooltip.Popup>
                <WarningMessage open={open} onExited={handleExited} />
              </Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>
      </Tooltip.Provider>
    </div>
  );
}
