"use client";
import { api, ApiError } from "@/components/client/fetcher";
import { useCart } from "@/components/client/cart-context";
import { flyToCart } from "@/components/client/fly-to-cart";
import { useToast } from "@/components/client/toast";
import { cn } from "@/lib/utils";
import { Heart, Minus, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const STEP = "grid h-full w-16 place-items-center transition hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white disabled:pointer-events-none disabled:opacity-50";

/** Add to cart, which turns into − n + like on the product cards, and Add to wishlist. */
export function BuyBox({ productId, available, children }: { productId: number; available: boolean; children?: React.ReactNode }) {
  const { items, setQty } = useCart();
  const toast = useToast();
  const router = useRouter();
  const qty = items[productId] ?? 0;
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    api<{ items: { productId: number }[] }>("/api/v1/wishlist").then((r) => setSaved(r.items.some((i) => i.productId === productId))).catch(() => {});
  }, [productId]);

  async function save() {
    try {
      await api("/api/v1/wishlist", { body: { productId, on: !saved } });
      setSaved(!saved);
      toast(saved ? "Removed from wishlist" : "Added to wishlist");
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
          <div className="max-md:hidden">
            {qty ? (
              <div className="flex h-14 w-full items-center justify-between overflow-hidden rounded-full bg-brand-600 text-lg font-bold text-white">
                <button type="button" onClick={() => void setQty(productId, qty - 1)} className={STEP} aria-label="Decrease quantity"><Minus className="size-5" /></button>
                <span aria-live="polite" className="tabular-nums">{qty}</span>
                <button type="button" onClick={(e) => { void setQty(productId, qty + 1); flyToCart(e.currentTarget); }} disabled={qty >= 10} className={STEP} aria-label="Increase quantity"><Plus className="size-5" /></button>
              </div>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  if (document.documentElement.dataset.loc === "none") return void window.dispatchEvent(new Event("open-location"));
                  void setQty(productId, 1);
                  flyToCart(e.currentTarget);
                }}
                className="h-14 w-full rounded-full bg-brand-600 text-lg font-bold text-white transition hover:bg-brand-700"
              >
                Add to cart
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="rounded-xl bg-bg-2 p-4 text-center text-sm font-medium text-ink-2">Not available near your location</div>
      )}
      <button onClick={save} className="flex items-center gap-2 px-1 text-base font-semibold" aria-pressed={saved}>
        <Heart className={cn("size-5 transition", saved && "fill-danger text-danger")} aria-hidden /> {saved ? "In wishlist" : "Add to wishlist"}
      </button>
    </div>
  );
}
