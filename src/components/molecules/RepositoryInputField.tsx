import {
  VisualizeButton,
  type VisualizeButtonState,
} from "@/components/atoms/VisualizeButton";
import styles from "./RepositoryInputField.module.css";

interface RepositoryInputFieldProps {
  value: string;
  onChange: (value: string) => void;
  buttonState: VisualizeButtonState;
  onClear: () => void;
}

export function RepositoryInputField({
  value,
  onChange,
  buttonState,
  onClear,
}: RepositoryInputFieldProps) {
  return (
    <div className="flex w-full items-center gap-1">
      <div className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 font-h8 border border-stroke-default bg-background-base focus-within:border-stroke-primary transition-colors duration-300">
        <span
          aria-hidden="true"
          className="shrink-0 text-text-secondary"
        >
          https://
        </span>
        <input
          id="repository-url"
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          type="text"
          inputMode="url"
          aria-label="GitHub repository URL after https://"
          value={value}
          onChange={(event) =>
            onChange(event.target.value.replace(/^https?:\/\//i, ""))
          }
          readOnly={buttonState === "loading" || buttonState === "clear"}
          placeholder="Github URL"
          className={`${styles.input} min-w-0 flex-1 outline-none bg-transparent text-text-primary placeholder:text-text-tertiary`}
        />
      </div>
      <VisualizeButton state={buttonState} onClear={onClear} />
    </div>
  );
}
