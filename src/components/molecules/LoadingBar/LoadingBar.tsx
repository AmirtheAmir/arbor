import { LoadingBarSegment } from "@/components/atoms/LoadingBarSegment";
import { LoadingPercentage } from "@/components/atoms/LoadingPercentage";

const SEGMENT_COUNT = 23;

interface LoadingBarProps {
  progress: number;
}

export function LoadingBar({ progress }: LoadingBarProps) {
  const filledSegments = Math.floor((progress / 100) * SEGMENT_COUNT);

  return (
    <div
      role="progressbar"
      aria-label="Loading repository"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progress}
      className="flex items-center gap-0.5"
    >
      <LoadingPercentage value={progress} />
      <div className="flex gap-1" aria-hidden="true">
        {Array.from({ length: SEGMENT_COUNT }, (_, index) => (
          <LoadingBarSegment key={index} filled={index < filledSegments} />
        ))}
      </div>
    </div>
  );
}
