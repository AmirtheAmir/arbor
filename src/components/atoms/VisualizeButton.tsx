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
      className={`group h-8 w-27.5 shrink-0 cursor-pointer p-0.5 font-h7 uppercase border border-stroke-default-active ${isLoading ? "text-text-inactive-primary" : "text-text-primary"} transition-colors duration-300`}
    >
      <span
        className={`flex h-full w-full items-center justify-center gap-0.5 whitespace-nowrap ${
          isLoading
            ? ""
            : "group-hover:gap-1.5 group-hover:bg-background-hover group-hover:text-text-inverse-primary"
        } transition-[gap,background-color,color] duration-300`}
      >
        <span
          className="inline-flex items-center justify-center "
          aria-hidden="true"
        >
          [
        </span>

        {isClear ? (
          <span className="inline-flex items-center gap-0.5 ">
            <span className="material-icons text-[20px]!">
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
          className="inline-flex items-center justify-center "
          aria-hidden="true"
        >
          ]
        </span>
      </span>
    </button>
  );
}
