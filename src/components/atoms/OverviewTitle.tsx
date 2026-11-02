import type { ReactNode } from "react";

interface OverviewTitleProps {
  title: string;
  value: ReactNode;
  badge?: string;
  fullWidth?: boolean;
}

export function OverviewTitle({ title, value, badge, fullWidth = false }: OverviewTitleProps) {
  return (
    <div className="flex min-w-0 items-start justify-between gap-2">
      <div className={`flex min-w-0 flex-col ${fullWidth ? "flex-1" : ""}`}>
        <span className="uppercase font-h8 text-text-inactive-primary">{title}</span>
        <div className={`min-w-0 wrap-break-word font-h7 text-text-primary ${fullWidth ? "w-full" : ""}`}>{value}</div>
      </div>
      {badge && <span className="self-end text-center inline-flex items-center justify-center w-15.5 py-1 font-h8 bg-background-secondary text-text-inverse-secondary">{badge}</span>}
    </div>
  );
}
// inline-flex items-center justify-center leading-none
