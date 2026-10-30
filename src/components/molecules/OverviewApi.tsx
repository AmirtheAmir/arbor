import { OverviewTitle } from "@/components/atoms/OverviewTitle";

export function OverviewApi() {
  return (
    <div className="flex flex-col gap-2">
      <OverviewTitle title="API endpoints" value="-" />
      <OverviewTitle title="Database" value="-" />
    </div>
  );
}
