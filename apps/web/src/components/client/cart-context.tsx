"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "./fetcher";
import { useToast } from "./toast";

interface CartCtx {
  items: Record<number, number>;
  count: number;
  ready: boolean;
  setQty: (productId: number, qty: number) => Promise<void>;
  refresh: () => Promise<void>;
}
const Ctx = createContext<CartCtx>({ items: {}, count: 0, ready: false, setQty: async () => {}, refresh: async () => {} });

/** Server-backed cart (guest cookie or user account). Updates are optimistic and rolled back on error. */
export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Record<number, number>>({});
  const [ready, setReady] = useState(false);
  const toast = useToast();
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const r = await api<{ items: { productId: number; qty: number }[] }>("/api/v1/cart");
      setItems(Object.fromEntries(r.items.map((i) => [i.productId, i.qty])));
    } catch {
      /* offline */
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const setQty = useCallback(
    async (productId: number, qty: number) => {
      const prev = items[productId] ?? 0;
      const my = ++seq.current;
      setItems((x) => {
        const n = { ...x };
        if (qty <= 0) delete n[productId];
        else n[productId] = qty;
        return n;
      });
      try {
        await api("/api/v1/cart", { method: "PUT", body: { productId, qty } });
      } catch (e) {
        if (my === seq.current)
          setItems((x) => {
            const n = { ...x };
            if (prev <= 0) delete n[productId];
            else n[productId] = prev;
            return n;
          });
        toast((e as Error).message, "err");
      }
    },
    [items, toast],
  );

  const value = useMemo(() => ({ items, count: Object.values(items).reduce((a, b) => a + b, 0), ready, setQty, refresh }), [items, ready, setQty, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useCart = () => useContext(Ctx);
