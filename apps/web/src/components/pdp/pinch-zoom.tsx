"use client";
import { Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

const MAX = 5;
const STEP = 2.5;

/**
 * Zooms what is inside it: two fingers, double tap, mouse wheel, trackpad pinch or the + and − buttons.
 * Zoomed in, one finger or the mouse moves the picture; not zoomed, a swipe goes to the next or previous one.
 */
export function PinchZoom({ children, onSwipe }: { children: ReactNode; onSwipe?: (step: 1 | -1) => void }) {
  const area = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const zoomTo = useRef<(scale: number) => void>(() => {});
  const swipe = useRef(onSwipe);
  const [scale, setScale] = useState(1);
  useEffect(() => { swipe.current = onSwipe; }, [onSwipe]);

  useEffect(() => {
    const box = area.current!;
    const el = content.current!;
    const at = { s: 1, x: 0, y: 0 };
    const fingers = new Map<number, { x: number; y: number }>();
    let from = { x: 0, y: 0, time: 0 };
    let pinched = false;
    let lastTap = { x: 0, y: 0, time: 0 };

    /** Draws the picture; it can never be dragged out of view. */
    function draw(smooth = false) {
      const mx = Math.max(0, (el.offsetWidth * at.s - box.clientWidth) / 2);
      const my = Math.max(0, (el.offsetHeight * at.s - box.clientHeight) / 2);
      at.x = Math.min(mx, Math.max(-mx, at.x));
      at.y = Math.min(my, Math.max(-my, at.y));
      el.style.transition = smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "transform .2s ease-out" : "none";
      el.style.transform = `translate3d(${at.x}px, ${at.y}px, 0) scale(${at.s})`;
      box.style.cursor = at.s > 1 ? "grab" : "zoom-in";
      setScale(Math.round(at.s * 100) / 100);
    }
    /** Zooms so that the point under the fingers or the mouse stays where it is. */
    function zoom(to: number, px?: number, py?: number, smooth = false) {
      const r = box.getBoundingClientRect();
      const cx = (px ?? r.left + r.width / 2) - r.left - r.width / 2;
      const cy = (py ?? r.top + r.height / 2) - r.top - r.height / 2;
      const s = Math.min(MAX, Math.max(1, to));
      at.x = cx - ((cx - at.x) * s) / at.s;
      at.y = cy - ((cy - at.y) * s) / at.s;
      at.s = s;
      draw(smooth);
    }
    zoomTo.current = (s) => zoom(s, undefined, undefined, true);

    const middle = () => {
      const [a, b] = [...fingers.values()];
      return { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2, gap: Math.max(1, Math.hypot(a!.x - b!.x, a!.y - b!.y)) };
    };
    function down(e: PointerEvent) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (fingers.size >= 2) return;
      if (!fingers.size) { from = { x: e.clientX, y: e.clientY, time: e.timeStamp }; pinched = false; }
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 2) pinched = true;
      try { box.setPointerCapture(e.pointerId); } catch { /* the finger is already up */ }
    }
    function move(e: PointerEvent) {
      const was = fingers.get(e.pointerId);
      if (!was) return;
      const now = { x: e.clientX, y: e.clientY };
      if (fingers.size === 2) {
        const a = middle();
        fingers.set(e.pointerId, now);
        const b = middle();
        at.x += b.x - a.x;
        at.y += b.y - a.y;
        zoom((at.s * b.gap) / a.gap, b.x, b.y);
        return;
      }
      fingers.set(e.pointerId, now);
      if (at.s > 1) { at.x += now.x - was.x; at.y += now.y - was.y; draw(); }
    }
    function up(e: PointerEvent) {
      if (!fingers.delete(e.pointerId) || fingers.size) return;
      if (e.type === "pointercancel" || pinched) return;
      const dx = e.clientX - from.x;
      const dy = e.clientY - from.y;
      if (Math.hypot(dx, dy) < 10) {
        const twice = e.timeStamp - lastTap.time < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40;
        lastTap = twice ? { x: 0, y: 0, time: 0 } : { x: e.clientX, y: e.clientY, time: e.timeStamp };
        if (twice) zoom(at.s > 1 ? 1 : STEP, e.clientX, e.clientY, true);
      } else if (at.s === 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) swipe.current?.(dx < 0 ? 1 : -1);
    }
    function wheel(e: WheelEvent) {
      e.preventDefault();
      // A trackpad pinch arrives as a wheel with Ctrl held, in small steps.
      zoom(at.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), e.clientX, e.clientY);
    }
    // Safari on a Mac tells about a trackpad pinch in its own way.
    let begin = 1;
    const gestureStart = (e: Event) => { e.preventDefault(); begin = at.s; };
    const gesture = (e: Event) => {
      e.preventDefault();
      const g = e as Event & { scale: number; clientX: number; clientY: number };
      if (!fingers.size) zoom(begin * g.scale, g.clientX, g.clientY);
    };
    const resize = new ResizeObserver(() => draw());
    resize.observe(box);
    box.addEventListener("pointerdown", down);
    box.addEventListener("pointermove", move);
    box.addEventListener("pointerup", up);
    box.addEventListener("pointercancel", up);
    box.addEventListener("wheel", wheel, { passive: false });
    box.addEventListener("gesturestart", gestureStart);
    box.addEventListener("gesturechange", gesture);
    return () => {
      resize.disconnect();
      box.removeEventListener("pointerdown", down);
      box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerup", up);
      box.removeEventListener("pointercancel", up);
      box.removeEventListener("wheel", wheel);
      box.removeEventListener("gesturestart", gestureStart);
      box.removeEventListener("gesturechange", gesture);
    };
  }, []);

  return (
    <div className="relative min-h-0 flex-1">
      <div ref={area} data-zoom-area className="grid size-full touch-none select-none place-items-center overflow-hidden p-4 [&_img]:pointer-events-none [&_img]:!aspect-square [&_img]:!h-auto">
        <div ref={content} className="w-full max-w-[min(42rem,62vh)] will-change-transform">{children}</div>
      </div>
      <div className="absolute bottom-3 right-4 flex items-center rounded-full border border-line bg-white shadow-sm">
        <button type="button" onClick={() => zoomTo.current(scale / 1.6)} disabled={scale <= 1} className="grid size-11 place-items-center rounded-full disabled:opacity-35" aria-label="Zoom out"><Minus className="size-5" /></button>
        <span className="w-11 text-center text-xs font-semibold tabular-nums" aria-live="polite">{Math.round(scale * 100)}%</span>
        <button type="button" onClick={() => zoomTo.current(scale * 1.6)} disabled={scale >= MAX} className="grid size-11 place-items-center rounded-full disabled:opacity-35" aria-label="Zoom in"><Plus className="size-5" /></button>
      </div>
    </div>
  );
}
