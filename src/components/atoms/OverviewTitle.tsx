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
        <span className="uppercase font-h8 text-text-secondary">{title}</span>
        <div className={`min-w-0 wrap-break-word font-h7 text-text-primary ${fullWidth ? "w-full" : ""}`}>
          {badge ? (
            <div className="flex min-w-0 items-center gap-3">
              <span className="inline-flex shrink-0 items-center gap-1 text-text-tertiary">
                <span className="material-icons text-[18px]! leading-none" aria-hidden="true">account_tree</span>
                {badge.replace(/^./, (letter) => letter.toUpperCase())}
              </span>
              <span className="min-w-0 wrap-break-word">{value}</span>
            </div>
          ) : value}
        </div>
      </div>
    </div>
  );
}
// inline-flex items-center justify-center leading-none
