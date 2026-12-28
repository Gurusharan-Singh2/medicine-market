"use client";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronUp, X, ZoomIn } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { PinchZoom } from "./pinch-zoom";

export interface Slide {
  key: string;
  thumb: ReactNode;
  full: ReactNode;
  label: string;
}

/** Product gallery: vertical thumbnails (horizontal on phones), main view and a zoom lightbox (two fingers on the picture open it too). */
export function Gallery({ slides }: { slides: Slide[] }) {
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [start, setStart] = useState(0);
  const VISIBLE = 4;
  useEffect(() => {
    if (!zoom) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoom(false);
      if (e.key === "ArrowRight") setI((x) => (x + 1) % slides.length);
      if (e.key === "ArrowLeft") setI((x) => (x - 1 + slides.length) % slides.length);
    };
    document.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", k);
      document.body.style.overflow = "";
    };
  }, [zoom, slides.length]);
  const s = slides[i]!;
  return (
    <div className="flex flex-col-reverse gap-3 md:flex-row md:gap-5">
      {slides.length > 1 && (
        <div className="flex items-center gap-2 md:w-[76px] md:flex-col">
          <div className="no-scrollbar flex gap-2 overflow-x-auto md:flex-col md:overflow-visible">
            {slides.map((x, n) => (
              <button
                key={x.key}
                onClick={() => setI(n)}
                className={cn("size-16 shrink-0 overflow-hidden rounded-xl border-2 bg-white p-1 transition md:size-[72px]", n === i ? "border-ink" : "border-line hover:border-ink-3", (n < start || n >= start + VISIBLE) && "md:hidden")}
                aria-label={`Show ${x.label}`}
                aria-current={n === i}
              >
                {x.thumb}
              </button>
            ))}
          </div>
          {slides.length > VISIBLE && (
            <button onClick={() => setStart((v) => (v + VISIBLE >= slides.length ? 0 : v + 1))} className="hidden size-9 place-items-center rounded-full border border-line bg-white md:grid" aria-label="More images">
              {start + VISIBLE >= slides.length ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </button>
          )}
        </div>
      )}
      <div className="relative min-w-0 flex-1 md:self-start">
        <button onClick={() => setZoom(true)} onTouchStart={(e) => { if (e.touches.length > 1) setZoom(true); }} className="block w-full cursor-zoom-in touch-pan-y" aria-label={`Zoom ${s.label}`}>
          {s.full}
        </button>
        <button onClick={() => setZoom(true)} className="absolute bottom-3 right-3 grid size-10 place-items-center rounded-full bg-white/90 shadow" aria-label="Zoom">
          <ZoomIn className="size-5" />
        </button>
      </div>
      {zoom &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex flex-col bg-white" role="dialog" aria-modal="true" aria-label="Image viewer">
            <div className="flex items-center justify-between p-4">
              <span className="text-sm text-ink-3">{s.label} · {i + 1} / {slides.length}</span>
              <button onClick={() => setZoom(false)} className="grid size-10 place-items-center rounded-full hover:bg-bg-2" aria-label="Close"><X className="size-6" /></button>
            </div>
            <PinchZoom key={s.key} onSwipe={(step) => setI((x) => (x + step + slides.length) % slides.length)}>{s.full}</PinchZoom>
            {slides.length > 1 && (
              <div className="flex justify-center gap-2 p-4">
                {slides.map((x, n) => (
                  <button key={x.key} onClick={() => setI(n)} className={cn("size-16 overflow-hidden rounded-xl border-2 p-1", n === i ? "border-ink" : "border-line")} aria-label={`Show ${x.label}`}>{x.thumb}</button>
                ))}
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
