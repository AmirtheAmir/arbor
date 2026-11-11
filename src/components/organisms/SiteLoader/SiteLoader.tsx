"use client";

import { useEffect, useState, type ReactNode } from "react";

import { DotmSquare5 } from "@/components/ui/dotm-square-5";

export function SiteLoader({ children }: { children: ReactNode }) {
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const timeout = window.setTimeout(() => setIsLoading(false), 5000);
    return () => window.clearTimeout(timeout);
  }, []);

  return (
    <>
      {isLoading && (
        <div className="fixed inset-0 z-100 flex items-center justify-center bg-background-base p-6 text-text-primary">
          <DotmSquare5 color="var(--color-text-primary)" ariaLabel="Loading Arbor" />
        </div>
      )}
      <div hidden={isLoading} inert={isLoading}>
        {children}
      </div>
    </>
  );
}
