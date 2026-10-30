import { OverviewTitle } from "@/components/atoms/OverviewTitle";

export function OverviewInfo({ updatedAt }: { updatedAt: string }) {
  const date = new Date(updatedAt);
  const lastUpdated = Number.isNaN(date.getTime())
    ? "-"
    : new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(date);

  return (
    <div className="flex flex-col gap-2">
      <OverviewTitle title="Entry point" value="-" />
      <OverviewTitle title="Last updated" value={lastUpdated} />
    </div>
  );
}
