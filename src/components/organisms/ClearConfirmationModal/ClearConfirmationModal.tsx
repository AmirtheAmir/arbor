"use client";

import { useCallback, useId, useRef } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { ConfirmationActions } from "@/components/molecules/ConfirmationActions/ConfirmationActions";
import styles from "./ClearConfirmationModal.module.css";

gsap.registerPlugin(useGSAP);

interface ClearConfirmationModalProps {
  onConfirm: () => void;
  onCancel: () => void;
}

export function ClearConfirmationModal({ onConfirm, onCancel }: ClearConfirmationModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const opening = useRef<gsap.core.Timeline | null>(null);
  const closing = useRef(false);
  const titleId = useId();

  const { contextSafe } = useGSAP(() => {
    const element = dialog.current;
    if (!element) return;
    closing.current = false;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element.showModal();
    cancelButton.current?.focus();

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    opening.current = gsap.timeline()
      .fromTo(backdrop.current, { opacity: 0, backdropFilter: "blur(0px)" }, {
        opacity: 1, backdropFilter: "blur(8px)", duration: reducedMotion ? 0 : 0.2, ease: "power2.out",
      })
      .fromTo(panel.current, { opacity: 0, scale: 0.98 }, {
        opacity: 1, scale: 1, duration: reducedMotion ? 0 : 0.2, ease: "power2.out",
      }, reducedMotion ? 0 : 0.12);

    return () => {
      if (element.open) element.close();
      document.body.style.overflow = previousOverflow;
      opening.current = null;
    };
  }, { scope: dialog });

  const handleDecision = useCallback((confirmed: boolean) => {
    contextSafe(() => {
      if (closing.current) return;
      closing.current = true;
      opening.current?.kill();
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      gsap.timeline({
        onComplete: () => {
          dialog.current?.close();
          if (confirmed) onConfirm();
          else onCancel();
        },
      })
        .to(panel.current, { opacity: 0, scale: 0.98, duration: reducedMotion ? 0 : 0.16, ease: "power2.inOut" })
        .to(backdrop.current, { opacity: 0, duration: reducedMotion ? 0 : 0.16, ease: "power2.inOut" }, 0);
    })();
  }, [contextSafe, onConfirm, onCancel]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className={styles.dialog}
      onCancel={(event) => { event.preventDefault(); handleDecision(false); }}
      onClick={(event) => {
        if (event.target === event.currentTarget || event.target === backdrop.current) {
          handleDecision(false);
        }
      }}
    >
      <div ref={backdrop} aria-hidden="true" className="fixed inset-0 bg-background-base-active backdrop-blur-[8px]" />
      <div
        ref={panel}
        className="relative flex h-32 w-96 max-w-[calc(100vw-48px)] flex-col items-center justify-center gap-3 border border-stroke-default bg-background-base-active px-6 py-4 backdrop-blur-[8px]"
      >
        <p id={titleId} className="m-0 font-h8 text-center text-text-primary">Do You Wish To Clear Your Visualization?</p>
        <ConfirmationActions
          cancelRef={cancelButton}
          onConfirm={() => handleDecision(true)}
          onCancel={() => handleDecision(false)}
        />
      </div>
    </dialog>
  );
}
