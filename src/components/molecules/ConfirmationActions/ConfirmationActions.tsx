import type { Ref } from "react";
import { ConfirmationButton } from "@/components/atoms/ConfirmationButton";
import { soundManager } from "@/lib/audio/soundManager";

interface ConfirmationActionsProps {
  onConfirm: () => void;
  onCancel: () => void;
  cancelRef?: Ref<HTMLButtonElement>;
}

export function ConfirmationActions({ onConfirm, onCancel, cancelRef }: ConfirmationActionsProps) {
  return (
    <div className="flex w-full items-center justify-center gap-6">
      <ConfirmationButton variant="muted" onClick={onConfirm}>Confirm</ConfirmationButton>
      <ConfirmationButton ref={cancelRef} variant="primary" onClick={() => { soundManager.play("nodes"); onCancel(); }}>Cancel</ConfirmationButton>
    </div>
  );
}
