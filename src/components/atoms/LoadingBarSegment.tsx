import type { Ref } from "react";

interface LoadingBarSegmentProps {
  ref?: Ref<HTMLSpanElement>;
}

export function LoadingBarSegment({ ref }: LoadingBarSegmentProps) {
  return (
    <span
      ref={ref}
      className="h-7 w-3.5 shrink-0 opacity-0 bg-text-accent"
    />
  );
}
