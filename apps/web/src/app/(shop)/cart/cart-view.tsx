"use client";
import { useCart } from "@/components/client/cart-context";
import { CartPanel } from "@/components/client/cart-panel";
import { inr } from "@/lib/utils";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import type { Quote } from "@medical/core";

export function Totals({ t }: { t: NonNullable<Quote["totals"]> }) {
  const row = (l: string, v: string, cls = "") => (
    <div className={`flex justify-between py-1 ${cls}`}>
      <span>{l}</span>
      <span>{v}</span>
    </div>
  );
  return (
    <div className="text-sm text-ink-2">
      {row("Item total (MRP)", inr(t.mrpTotal))}
      {Number(t.savings) > 0 && row("Product discount & coupon", `− ${inr(Number(t.savings))}`, "text-brand-600")}
      {row("Delivery fee", Number(t.deliveryFee) - Number(t.surgeFee) > 0 ? inr(Number(t.deliveryFee) - Number(t.surgeFee)) : "FREE")}
      {Number(t.surgeFee) > 0 && row("Surge charge (high demand)", inr(t.surgeFee))}
      {Number(t.smallCartFee) > 0 && row("Small cart charge", inr(t.smallCartFee))}
      {row("Platform fee", inr(t.platformFee))}
      {Number(t.tip) > 0 && row("Tip for delivery partner", inr(t.tip))}
      {Number(t.donation) > 0 && row("Donation", inr(t.donation))}
      <div className="mt-1 flex justify-between border-t border-line pt-2 text-base font-bold text-ink">
        <span>To pay</span>
        <span>{inr(t.total)}</span>
      </div>
      <p className="mt-1 text-[11px] text-ink-3">Prices include GST of {inr(t.taxIncluded)}.</p>
    </div>
  );
}

/** /cart page: the same panel as the mini cart. `?add=12:1,34:2` (shared cart links) adds those items first. */
export function CartView() {
  const { ready, setQty } = useCart();
  const router = useRouter();
  const params = useSearchParams();
  const add = params.get("add");
  useEffect(() => {
    if (!ready || !add) return;
    const pairs = add.split(",").slice(0, 20).map((x) => x.split(":").map(Number)).filter(([id, qty]) => Number.isInteger(id) && id! > 0 && Number.isInteger(qty) && qty! >= 1);
    void Promise.all(pairs.map(([id, qty]) => setQty(id!, Math.min(10, qty!)))).finally(() => router.replace("/cart"));
  }, [ready, add]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="-mx-4 -mt-4 bg-[#f4f6fb] md:mx-auto md:mt-0 md:max-w-xl md:rounded-2xl">
      <CartPanel page />
    </div>
  );
}
