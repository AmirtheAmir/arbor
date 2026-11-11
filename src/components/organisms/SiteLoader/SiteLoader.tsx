"use client";

import { useRef, useState, type ReactNode } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";

import { DotmSquare5 } from "@/components/ui/dotm-square-5";
import { soundManager } from "@/lib/audio/soundManager";

gsap.registerPlugin(useGSAP);

export function createSiteLoaderTimeline(element: HTMLDivElement, reducedMotion: boolean, onComplete: () => void) {
  return gsap.timeline()
    .call(() => { soundManager.play("openSite", { retryOnInteraction: false }); }, [], 5)
    .to(element, {
      yPercent: -100,
      duration: reducedMotion ? 0 : 0.8,
      ease: "power2.inOut",
    }, 5)
    .call(onComplete);
}

export function SiteLoader({ children }: { children: ReactNode }) {
  const [isLoading, setIsLoading] = useState(true);
  const loader = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const element = loader.current;
    if (!element) return;
    const disconnect = soundManager.connect();
    soundManager.preload();
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    createSiteLoaderTimeline(element, reducedMotion, () => setIsLoading(false));

    return () => {
      soundManager.stop("openSite");
      disconnect();
    };
  }, { scope: loader });

  return (
    <>
      {isLoading && (
        <div ref={loader} className="fixed inset-0 z-100 flex items-center justify-center bg-background-base p-6 text-text-primary">
          <DotmSquare5 color="var(--color-text-primary)" ariaLabel="Loading Arbor" />
        </div>
      )}
      <div aria-hidden={isLoading} inert={isLoading}>
        {children}
      </div>
    </>
  );
}
