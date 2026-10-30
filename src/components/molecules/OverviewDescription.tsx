import { OverviewTitle } from "@/components/atoms/OverviewTitle";

export function OverviewDescription({ description }: { description: string | null }) {
  return <OverviewTitle title="Description" value={description ?? "-"} />;
}
