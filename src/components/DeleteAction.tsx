"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import "./delete.css";
import {FeedbackNotice} from "./FeedbackNotice";

export function DeleteAction({
  kind,
  name,
  impact,
  onDelete,
  disabled,
  label,
  children,
  className,
}: {
  kind: string;
  name: string;
  impact: string;
  onDelete: () => void | Promise<void>;
  disabled?: boolean;
  label?: string;
  children?: ReactNode;
  className?: string;
}) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const title = label || "Delete " + kind;
  async function submit() {
    if (pending) return;
    const button = trigger.current;
    setPending(true);
    setError("");
    try {
      await onDelete();
      ref.current?.close();
      requestAnimationFrame(() => {
        if (button?.isConnected) button.focus();
        else if (document.activeElement === document.body) {
          const target = document.querySelector<HTMLElement>(
            'main nav [aria-pressed="true"], main h1, main',
          );
          if (target) {
            if (target.tabIndex < 0) target.tabIndex = -1;
            target.focus({ preventScroll: true });
          }
        }
      });
    } catch (e) {
      setError(
        e instanceof Error && e.message
          ? e.message
          : "Delete failed. Please retry.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <button
        ref={trigger}
        type="button"
        disabled={disabled}
        className={className || "delete-trigger noPrint"}
        aria-label={title}
        aria-haspopup="dialog"
        onClick={() => {
          setError("");
          ref.current?.showModal();
          ref.current?.querySelector("button")?.focus();
        }}
      >
        {children ?? title}
      </button>
      <dialog
        ref={ref}
        className="delete-modal"
        aria-labelledby={id}
        aria-describedby={id + "-body"}
        onCancel={(e) => {
          if (pending) e.preventDefault();
        }}
        onClose={() => trigger.current?.focus()}
      >
        <h2 id={id}>
          Delete {kind} “{name}”?
        </h2>
        <p id={id + "-body"}>{impact} This cannot be undone.</p>
        {error && <FeedbackNotice tone="error" message={error}/>}
        <div aria-busy={pending}>
          <button
            type="button"
            disabled={pending}
            onClick={() => ref.current?.close()}
          >
            Cancel
          </button>
          <button type="button" disabled={pending} onClick={submit}>
            {pending ? "Deleting…" : "Delete"}
          </button>
        </div>
      </dialog>
    </>
  );
}
