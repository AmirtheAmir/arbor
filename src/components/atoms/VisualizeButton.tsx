export type VisualizeButtonState = "default" | "loading" | "clear";

interface VisualizeButtonProps {
  state: VisualizeButtonState;
  onClear: () => void;
}

export function VisualizeButton({ state, onClear }: VisualizeButtonProps) {
  const isClear = state === "clear";
  const isLoading = state === "loading";

  return (
    <button
      type={isClear ? "button" : "submit"}
      onClick={isClear ? onClear : undefined}
      disabled={isLoading}
      aria-label={
        isClear
          ? "Clear repository"
          : state === "loading"
            ? "Loading repository"
            : "Visualize repository"
      }
      className={`group h-8 w-27.5 shrink-0 cursor-pointer p-0.5 font-h8 uppercase border ${isLoading ? "border-stroke-default-active text-text-inactive-primary" : "border-stroke-default-active text-text-primary"} transition-colors duration-300`}
    >
      <span
        className={`flex h-full w-full items-center justify-center gap-0.5 ${isLoading ? "" : "group-hover:gap-1.5 group-hover:bg-background-hover group-hover:text-text-inverse-primary"} transition-[gap,background-color,color] duration-300`}
      >
        <span aria-hidden="true">[</span>
        {isLoading ? (
          <span>loading</span>
        ) : isClear ? (
          <span className="inline-flex items-center gap-0.5">
            <span className="material-icons text-[18px]" aria-hidden="true">
              close
            </span>
            <span>clear</span>
          </span>
        ) : (
          <span>visualize</span>
        )}
        <span aria-hidden="true">]</span>
      </span>
    </button>
  );
}
