"use client";
import { useEffect } from "react";

/** The sideways scrolling row around `target` that has more to show, if any. */
function rowOf(target: EventTarget | null): HTMLElement | null {
  let el = target instanceof Element ? target.closest<HTMLElement>(".overflow-x-auto") : null;
  while (el && el.scrollWidth <= el.clientWidth + 2) el = el.parentElement?.closest<HTMLElement>(".overflow-x-auto") ?? null;
  return el;
}

/** Where the row comes to rest: at the start of a card when it snaps to its cards, else just there. */
function restingPlace(el: HTMLElement, wanted: number) {
  const max = el.scrollWidth - el.clientWidth;
  const left = Math.min(max, Math.max(0, wanted));
  const style = getComputedStyle(el);
  if (el.dataset.snap !== "1" || left >= max - 2) return left;
  const origin = el.getBoundingClientRect().left + (parseFloat(style.scrollPaddingLeft) || 0) - el.scrollLeft;
  let best = max;
  for (const child of el.children) {
    const at = Math.min(max, Math.max(0, child.getBoundingClientRect().left - origin));
    if (Math.abs(at - left) < Math.abs(best - left)) best = at;
  }
  return best;
}

/**
 * Lets people with a mouse drag every sliding row (class overflow-x-auto) of the shop, as with a finger on a phone:
 * the row follows the mouse, keeps some speed when it is let go, and stops at a card. Touch and trackpads scroll natively.
 */
export function DragScroll() {
  useEffect(() => {
    let press: { el: HTMLElement; x: number; from: number; moved: boolean; lastX: number; lastT: number; speed: number } | null = null;
    let frame = 0;
    let gliding: HTMLElement | null = null;

    const release = (el: HTMLElement) => {
      el.style.scrollSnapType = "";
      el.style.scrollBehavior = "";
      delete el.dataset.snap;
    };
    const stopGlide = () => {
      cancelAnimationFrame(frame);
      if (gliding) release(gliding);
      gliding = null;
    };

    const glide = (el: HTMLElement, speed: number) => {
      const from = el.scrollLeft;
      const to = restingPlace(el, from + speed * 320);
      const time = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : Math.min(700, 260 + Math.abs(to - from) * 0.9);
      const t0 = performance.now();
      gliding = el;
      const step = (now: number) => {
        const p = time ? Math.min(1, Math.max(0, (now - t0) / time)) : 1;
        el.scrollLeft = from + (to - from) * (1 - (1 - p) ** 3);
        if (p < 1) frame = requestAnimationFrame(step);
        else stopGlide();
      };
      frame = requestAnimationFrame(step);
    };

    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      const el = rowOf(e.target);
      if (!el || (e.target as Element).closest("input, textarea, select")) return;
      stopGlide();
      press = { el, x: e.clientX, from: el.scrollLeft, moved: false, lastX: e.clientX, lastT: e.timeStamp, speed: 0 };
    };

    const move = (e: PointerEvent) => {
      if (!press) {
        // The hand shows which rows can be dragged.
        if (e.pointerType === "mouse") rowOf(e.target)?.classList.add("can-drag");
        return;
      }
      if (!(e.buttons & 1)) return up(); // let go outside the window
      const dx = e.clientX - press.x;
      if (!press.moved) {
        if (Math.abs(dx) < 6) return; // still a click
        press.moved = true;
        if (getComputedStyle(press.el).scrollSnapType !== "none") press.el.dataset.snap = "1";
        press.el.style.scrollSnapType = "none";
        press.el.style.scrollBehavior = "auto";
        document.documentElement.classList.add("dragging-row");
        window.getSelection()?.removeAllRanges();
      }
      press.el.scrollLeft = press.from - dx;
      const dt = e.timeStamp - press.lastT;
      if (dt > 0) {
        press.speed = 0.7 * ((press.lastX - e.clientX) / dt) + 0.3 * press.speed;
        press.lastX = e.clientX;
        press.lastT = e.timeStamp;
      }
    };

    const up = (e?: PointerEvent) => {
      if (!press) return;
      const { el, moved, speed, lastT } = press;
      press = null;
      if (!moved) return;
      document.documentElement.classList.remove("dragging-row");
      // The click that ends a drag must not open the card.
      const swallow = (c: MouseEvent) => { c.preventDefault(); c.stopPropagation(); };
      window.addEventListener("click", swallow, true);
      setTimeout(() => window.removeEventListener("click", swallow, true), 50);
      // Held still before letting go: no extra speed.
      glide(el, e && e.timeStamp - lastT > 80 ? 0 : Math.max(-3, Math.min(3, speed)));
    };

    // Browsers would otherwise start dragging the picture or link itself.
    const nativeDrag = (e: DragEvent) => { if (press) e.preventDefault(); };

    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
    document.addEventListener("dragstart", nativeDrag, true);
    window.addEventListener("wheel", stopGlide, { passive: true });
    return () => {
      stopGlide();
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", up);
      document.removeEventListener("dragstart", nativeDrag, true);
      window.removeEventListener("wheel", stopGlide);
    };
  }, []);
  return null;
}
