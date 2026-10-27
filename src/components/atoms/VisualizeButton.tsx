export type VisualizeButtonState = "default" | "loading" | "clear";

interface VisualizeButtonProps {
  state: VisualizeButtonState;
  onClear: () => void;
}

export function VisualizeButton({ state, onClear }: VisualizeButtonProps) {
  const isClear = state === "clear";

  return (
    <button
      type={isClear ? "button" : "submit"}
      onClick={isClear ? onClear : undefined}
      disabled={state === "loading"}
      aria-label={
        isClear
          ? "Clear repository"
          : state === "loading"
            ? "Loading repository"
            : "Visualize repository"
      }
      className="font-h7 flex w-27.5 uppercase shrink-0 items-center justify-center gap-1 text-crim-500 transition-[gap] duration-300 hover:gap-2 cursor-pointer"
    >
      <span aria-hidden="true">[</span>
      {state === "loading" ? (
        <span className="text-crim-500 uppercase">loading</span>
      ) : isClear ? (
        <span className="inline-flex items-center gap-1">
          <span
            className="material-icons leading-none"
            style={{ fontSize: 20 }}
            aria-hidden="true"
          >
            close
          </span>
          <span>clear</span>
        </span>
      ) : (
        <span>Visualize</span>
      )}
      <span aria-hidden="true">]</span>
    </button>
  );
}
