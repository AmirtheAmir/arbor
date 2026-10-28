interface LoadingPercentageProps {
  value: number;
}

export function LoadingPercentage({ value }: LoadingPercentageProps) {
  return <span className="font-h8 w-[35px] shrink-0 text-left tabular-nums">{value}%</span>;
}
