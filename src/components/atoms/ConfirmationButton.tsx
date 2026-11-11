import type { Ref } from "react";
import { soundManager } from "@/lib/audio/soundManager";

interface ConfirmationButtonProps {
  children: string;
  variant: "muted" | "primary";
  onClick: () => void;
  ref?: Ref<HTMLButtonElement>;
}

export function ConfirmationButton({
  children,
  variant,
  onClick,
  ref,
}: ConfirmationButtonProps) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      onMouseEnter={() => { soundManager.play("button"); }}
      className={`group h-8 w-28.5 shrink-0 cursor-pointer border p-0.5 font-h8 uppercase transition-colors duration-300 hover:border-stroke-primary ${
        variant === "muted"
          ? "border-stroke-default text-text-tertiary"
          : "border-stroke-primary text-text-primary"
      }`}
    >
      <span className="flex h-full w-full items-center justify-center gap-0 whitespace-nowrap transition-[gap,background-color,color] duration-300 group-hover:gap-1.5 group-hover:bg-background-inverse group-hover:text-text-on-accent">
        <span
          aria-hidden="true"
          className="material-icons inline-flex h-4.5 w-4.5 shrink-0 rotate-90 items-center justify-center text-[18px]! leading-none"
        >
          space_bar
        </span>

        <span className="inline-flex items-center justify-center">
          {children}
        </span>

        <span
          aria-hidden="true"
          className="material-icons inline-flex h-4.5 w-4.5 shrink-0 -rotate-90 items-center justify-center text-[18px]! leading-none"
        >
          space_bar
        </span>
      </span>
    </button>
  );
}
