"use client";
import { Minus, Plus } from "lucide-react";
import { useCart } from "./cart-context";
import { flyToCart } from "./fly-to-cart";
import { cn } from "@/lib/utils";

export function AddToCart({ productId, disabled, size = "sm", className }: { productId: number; disabled?: boolean; size?: "sm" | "lg"; className?: string }) {
  const { items, setQty } = useCart();
  const qty = items[productId] ?? 0;
  const h = size === "lg" ? "h-12 text-base" : "h-9 text-sm";
  if (disabled) return <span className={cn("inline-flex items-center justify-center rounded-[10px] border border-line px-3 font-semibold text-ink-3", h, className)}>Unavailable</span>;
  if (!qty)
    return (
      <button
        type="button"
        onClick={(e) => {
          // Ask for a deliverable location before the first item goes into the cart.
          if (document.documentElement.dataset.loc === "none") return void window.dispatchEvent(new Event("open-location"));
          void setQty(productId, 1);
          flyToCart(e.currentTarget);
        }} className={cn("inline-flex min-w-[72px] items-center justify-center rounded-[10px] border border-brand-600 bg-white px-4 font-bold text-brand-600 transition hover:bg-brand-50 active:scale-95", h, className)} aria-label="Add to cart">
        ADD
      </button>
    );
  return (
    <div className={cn("inline-flex min-w-[72px] items-center justify-between overflow-hidden rounded-[10px] bg-brand-600 font-bold text-white", h, className)}>
      <button type="button" className="grid h-full w-8 place-items-center @max-[150px]:w-7 active:bg-brand-700" onClick={() => setQty(productId, qty - 1)} aria-label="Decrease quantity">
        <Minus className="size-4" />
      </button>
      <span aria-live="polite">{qty}</span>
      <button type="button" className="grid h-full w-8 place-items-center @max-[150px]:w-7 active:bg-brand-700 disabled:opacity-50" onClick={(e) => { void setQty(productId, qty + 1); flyToCart(e.currentTarget); }} disabled={qty >= 10} aria-label="Increase quantity">
        <Plus className="size-4" />
      </button>
    </div>
  );
}

/** Compact "+ Add" pill that sits on a product image (turns into a − n + stepper). */
export function AddPill({ productId, disabled, className }: { productId: number; disabled?: boolean; className?: string }) {
  const { items, setQty } = useCart();
  const qty = items[productId] ?? 0;
  if (disabled) return null;
  if (!qty)
    return (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          if (document.documentElement.dataset.loc === "none") return void window.dispatchEvent(new Event("open-location"));
          void setQty(productId, 1);
          flyToCart(e.currentTarget);
        }}
        className={cn("flex h-9 items-center gap-1 rounded-full bg-brand-600 pl-2.5 pr-3.5 text-sm font-bold text-white shadow-md transition hover:bg-brand-700 active:scale-95", className)}
        aria-label="Add to cart"
      >
        <Plus className="size-4 stroke-[3]" /> Add
      </button>
    );
  return (
    <div className={cn("flex h-9 items-center overflow-hidden rounded-full bg-brand-600 text-sm font-bold text-white shadow-md", className)} onClick={(e) => e.preventDefault()}>
      <button type="button" className="grid h-full w-8 place-items-center active:bg-brand-700" onClick={() => setQty(productId, qty - 1)} aria-label="Decrease quantity"><Minus className="size-4" /></button>
      <span className="min-w-4 text-center" aria-live="polite">{qty}</span>
      <button type="button" className="grid h-full w-8 place-items-center active:bg-brand-700 disabled:opacity-50" onClick={(e) => { void setQty(productId, qty + 1); flyToCart(e.currentTarget); }} disabled={qty >= 10} aria-label="Increase quantity"><Plus className="size-4" /></button>
    </div>
  );
}
