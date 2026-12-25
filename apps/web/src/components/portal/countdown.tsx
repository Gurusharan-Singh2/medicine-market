"use client";
import { useEffect, useState } from "react";

export function Countdown({ to, onEnd }: { to: string | Date; onEnd?: () => void }) {
  const end = new Date(to).getTime();
  const [left, setLeft] = useState(Math.max(0, Math.round((end - Date.now()) / 1000)));
  useEffect(() => {
    const t = setInterval(() => {
      const l = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(l);
      if (l === 0) {
        clearInterval(t);
        onEnd?.();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [end, onEnd]);
  return <span className={`font-mono font-bold tabular-nums ${left < 15 ? "text-danger" : ""}`}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>;
}
