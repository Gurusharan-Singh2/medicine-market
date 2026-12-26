"use client";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";

type Toast = { id: number; msg: string; tone: "ok" | "err" };
const Ctx = createContext<(msg: string, tone?: "ok" | "err") => void>(() => {});

export function ToastProvider({ children, top }: { children: ReactNode; top?: boolean }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((msg: string, tone: "ok" | "err" = "ok") => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, msg, tone }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 3200);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className={`pointer-events-none fixed inset-x-0 z-[70] flex flex-col items-center gap-2 px-4 ${top ? "top-[calc(var(--safe-top)+0.75rem)]" : "bottom-44 md:bottom-6"}`} aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="pointer-events-auto flex max-w-md items-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm text-white shadow-pop">
            {t.tone === "ok" ? <CheckCircle2 className="size-4 text-brand-200" /> : <AlertCircle className="size-4 text-red-300" />}
            {t.msg}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
