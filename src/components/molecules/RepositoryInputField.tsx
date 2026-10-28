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
  return (
    <div className="flex w-full flex-col items-center gap-2">
      <input
        id="repository-url"
        type="text"
        inputMode="url"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        readOnly={buttonState !== "default"}
        placeholder="GitHub URL"
        className={`${styles.input} ${buttonState === "clear" ? styles.loaded : ""} font-h7 min-w-0 flex-1 w-full border border-violet-1200 bg-violet-1200 px-2 py-2.5 outline-none placeholder:text-crim-500-32 focus-visible:border-violet-900 transition-color duration-300`}
      />
      <VisualizeButton state={buttonState} onClear={onClear} />
    </div>
  );
}
