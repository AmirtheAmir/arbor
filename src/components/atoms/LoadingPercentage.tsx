import type { Ref } from "react";

interface LoadingPercentageProps {
  ref?: Ref<HTMLSpanElement>;
}

export function LoadingPercentage({ ref }: LoadingPercentageProps) {
  return <span ref={ref} className="w-8.5 shrink-0 font-h8 tabular-nums text-text-accent">0%</span>;
}
