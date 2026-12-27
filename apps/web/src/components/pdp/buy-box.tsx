"use client";
import { api, ApiError } from "@/components/client/fetcher";
import { useCart } from "@/components/client/cart-context";
import { openCart } from "@/components/client/cart-panel";
import { useToast } from "@/components/client/toast";
import { cn } from "@/lib/utils";
import { Bookmark, ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Quantity picker + Add to cart + Save (wishlist). */
export function BuyBox({ productId, available, children }: { productId: number; available: boolean; children?: React.ReactNode }) {
  const { items, setQty } = useCart();
  const toast = useToast();
  const router = useRouter();
  const inCart = items[productId] ?? 0;
  const [qty, setSel] = useState(1);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (inCart) setSel(inCart);
  }, [inCart]);
  useEffect(() => {
    api<{ items: { productId: number }[] }>("/api/v1/wishlist").then((r) => setSaved(r.items.some((i) => i.productId === productId))).catch(() => {});
  }, [productId]);

  async function add() {
    if (document.documentElement.dataset.loc === "none") return window.dispatchEvent(new Event("open-location"));
    setBusy(true);
    try {
      await setQty(productId, qty);
      toast(inCart ? "Cart updated" : `Added ${qty} to cart`);
      if (!inCart) openCart();
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    try {
      await api("/api/v1/wishlist", { body: { productId, on: !saved } });
      setSaved(!saved);
      toast(saved ? "Removed from saved items" : "Saved to your wishlist");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) router.push(`/login?next=${encodeURIComponent(location.pathname)}`);
    }
  }

  return (
    <div className="space-y-4">
      {children}
      {available ? (
        <>
          {/* Phones have the bar at the bottom for this */}
          <div className="space-y-4 max-md:hidden">
          <label className="block">
            <span className="mb-1.5 block text-sm text-ink-2">Quantity</span>
            <span className="relative block">
              <select value={qty} onChange={(e) => setSel(Number(e.target.value))} className="h-12 w-full appearance-none rounded-xl bg-bg-2 px-4 text-center text-base font-medium focus:outline-none focus:ring-2 focus:ring-brand-500">
                {Array.from({ length: 10 }, (_, n) => n + 1).map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2" />
            </span>
          </label>
          <button onClick={add} disabled={busy || (inCart > 0 && inCart === qty)} className="h-14 w-full rounded-full bg-brand-600 text-lg font-bold text-white transition hover:bg-brand-700 disabled:opacity-60">
            {inCart ? (inCart === qty ? `${inCart} in your cart` : "Update cart") : "Add to cart"}
          </button>
          {inCart > 0 && (
            <button onClick={() => setQty(productId, 0)} className="-mt-2 w-full text-center text-sm font-semibold text-ink-3 hover:text-danger">Remove from cart</button>
          )}
          </div>
        </>
      ) : (
        <div className="rounded-xl bg-bg-2 p-4 text-center text-sm font-medium text-ink-2">Not available near your location</div>
      )}
      <button onClick={save} className="flex items-center gap-2 px-1 text-base font-semibold" aria-pressed={saved}>
        <Bookmark className={cn("size-5", saved && "fill-ink")} /> {saved ? "Saved" : "Save"}
      </button>
    </div>
  );
}
