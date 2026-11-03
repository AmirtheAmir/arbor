interface LoadingPercentageProps {
  value: number;
}

export function LoadingPercentage({ value }: LoadingPercentageProps) {
  return <span className="w-8.75 shrink-0 font-h8 tabular-nums text-text-accent">{value}%</span>;
}
