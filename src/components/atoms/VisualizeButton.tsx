import { soundManager } from "@/lib/audio/soundManager";

export type VisualizeButtonState = "disabled" | "default" | "loading" | "clear";

interface VisualizeButtonProps {
  state: VisualizeButtonState;
  onClear: () => void;
}

export function VisualizeButton({ state, onClear }: VisualizeButtonProps) {
  const isClear = state === "clear";
  const isLoading = state === "loading";
  const isInactive = state === "disabled" || isLoading;

  return (
    <button
      type={isClear ? "button" : "submit"}
      onClick={isClear ? () => { soundManager.play("nodes"); onClear(); } : undefined}
      onMouseEnter={() => { if (!isInactive) soundManager.play(isClear ? "nodes" : "button"); }}
      disabled={isInactive}
      aria-label={
        isClear
          ? "Clear repository"
          : state === "loading"
            ? "Loading repository"
            : "Visualize repository"
      }
      className={`group h-8 w-28.5 shrink-0 p-0.5 font-h8 uppercase border ${isInactive ? "cursor-default border-stroke-default text-text-tertiary" : "cursor-pointer border-stroke-primary text-text-primary hover:border-stroke-accent"} transition-colors duration-300`}
    >
      <span
        className={`flex h-full w-full items-center justify-center gap-0 whitespace-nowrap ${
          isInactive
            ? ""
            : "group-hover:gap-1.5 group-hover:bg-background-interactive-hover group-hover:text-text-on-accent"
        } transition-[gap,background-color,color] duration-300`}
      >
        <span
          className="material-icons inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rotate-90 text-[18px]! leading-none"
          aria-hidden="true"
        >
          space_bar
        </span>

        {isClear ? (
          <span className="inline-flex items-center gap-1">
            <span className="material-icons text-[18px]! leading-none" aria-hidden="true">
              close
            </span>
            clear
          </span>
        ) : (
          <span className="inline-flex items-center justify-center ">
            {isLoading ? "loading" : "visualize"}
          </span>
        )}

        <span
          className="material-icons inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center -rotate-90 text-[18px]! leading-none"
          aria-hidden="true"
        >
          space_bar
        </span>
      </span>
    </button>
  );
}
