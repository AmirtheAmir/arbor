interface LoadingBarSegmentProps {
  filled: boolean;
}

export function LoadingBarSegment({ filled }: LoadingBarSegmentProps) {
  return (
    <span
      aria-hidden="true"
      className={`h-7 w-3 shrink-0 bg-crim-500 ${filled ? "visible" : "invisible"}`}
    />
  );
}
