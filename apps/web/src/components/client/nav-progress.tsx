"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * Thin top progress bar: starts on any internal link click (or programmatic `nav-start` event)
 * and completes when the URL changes — instant feedback even on slow connections.
 */
export function NavProgress() {
  const path = usePathname();
  const params = useSearchParams();
  const [w, setW] = useState(0);
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const start = () => {
    if (timer.current) clearInterval(timer.current);
    setOn(true);
    setW(8);
    timer.current = setInterval(() => setW((x) => (x < 85 ? x + (90 - x) * 0.08 : x)), 200);
  };
  const done = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setW(100);
    setTimeout(() => {
      setOn(false);
      setW(0);
    }, 250);
  };

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      // Capture phase: Next <Link> calls preventDefault in its own handler, so we look before it does.
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.ariaHasPopup) return; // aria-haspopup: opens a panel, such as the cart
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      start();
    };
    const onStart = () => start();
    document.addEventListener("click", onClick, true);
    window.addEventListener("nav-start", onStart);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("nav-start", onStart);
    };
  }, []);

  useEffect(() => {
    if (on) done();
  }, [path, params]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!on) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[80] h-[3px]" aria-hidden>
      <div className="h-full bg-brand-500 shadow-[0_0_8px_var(--brand-500)] transition-[width] duration-200 ease-out" style={{ width: `${w}%` }} />
    </div>
  );
}
