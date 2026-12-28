"use client";
import { Loader2, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** "Are you sure?" on top of everything, also of another window. `onConfirm` closes it itself when it is done. */
export function ConfirmDialog({ title, text, confirmLabel, onConfirm, onClose }: { title: string; text: React.ReactNode; confirmLabel: string; onConfirm: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    cancel.current?.focus();
    return () => before?.focus?.();
  }, []);
  useEffect(() => {
    // Escape closes this question only, not the window under it.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      if (!busy) onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [busy, onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/50 p-5" onClick={(e) => { e.stopPropagation(); if (!busy) onClose(); }}>
      <div role="alertdialog" aria-modal="true" aria-label={title} className="w-full max-w-[360px] rounded-2xl bg-white p-6 text-center shadow-pop" onClick={(e) => e.stopPropagation()}>
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-danger-bg text-danger"><Trash2 className="size-6" aria-hidden /></span>
        <h2 className="mt-4 text-lg font-bold">{title}</h2>
        <div className="mt-1.5 text-sm leading-relaxed text-ink-2">{text}</div>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button ref={cancel} type="button" disabled={busy} onClick={onClose} className="h-12 rounded-xl border border-line font-semibold hover:bg-bg-2 disabled:opacity-60">Cancel</button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try { await onConfirm(); } finally { setBusy(false); }
            }}
            className="flex h-12 items-center justify-center gap-2 rounded-xl bg-danger font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />} {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
