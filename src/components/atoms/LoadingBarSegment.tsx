interface LoadingBarSegmentProps {
  filled: boolean;
}

export function LoadingBarSegment({ filled }: LoadingBarSegmentProps) {
  return (
    <span
      aria-hidden="true"
      className={`h-7 w-3.5 shrink-0 ${filled ? "visible" : "invisible"} bg-background-hover`}
    />
  );
}
