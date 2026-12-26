"use client";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Mobile bottom sheet; centred dialog on larger screens. */
export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 md:items-center" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className={cn("sheet-enter pb-safe max-h-[88vh] w-full overflow-y-auto rounded-t-2xl bg-white md:rounded-2xl", wide ? "md:max-w-3xl" : "md:max-w-lg")} onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-4 py-3">
          <div className="mx-auto h-1 w-10 rounded-full bg-line md:hidden absolute left-1/2 top-1.5 -translate-x-1/2" />
          <h2 className="text-base font-bold">{title}</h2>
          <button onClick={onClose} className="grid size-8 place-items-center rounded-full hover:bg-bg-2" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
