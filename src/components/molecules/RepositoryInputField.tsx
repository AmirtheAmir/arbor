import { VisualizeButton, type VisualizeButtonState } from "@/components/atoms/VisualizeButton";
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
  const editableValue = value.replace(/^https?:\/\//i, "");

  return (
    <div className="flex w-full items-center gap-2">
      <div className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 font-h8 border-b border-stroke-default-inactive bg-background-primary focus-within:border-stroke-default-active transition-colors duration-300">
        <span aria-hidden="true" className="shrink-0 text-text-inactive-secondary">https://</span>
        <input
          id="repository-url"
          type="text"
          inputMode="url"
          aria-label="GitHub repository URL after https://"
          value={editableValue}
          onChange={(event) => onChange(`https://${event.target.value.replace(/^https?:\/\//i, "")}`)}
          readOnly={buttonState !== "default"}
          placeholder="Github URL"
          className={`${styles.input} min-w-0 flex-1 outline-none bg-transparent text-text-primary placeholder:text-text-inactive-primary`}
        />
      </div>
      <VisualizeButton state={buttonState} onClear={onClear} />
    </div>
  );
}
