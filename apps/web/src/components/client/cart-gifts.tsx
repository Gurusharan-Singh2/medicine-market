"use client";
import { giftDay, giftName } from "@/lib/spin";
import { cn, inr } from "@/lib/utils";
import type { GiftOffer } from "@medical/core";
import { Bike, Gift } from "lucide-react";

/** Spin gifts that apply by themselves, in the cart and at checkout. The customer can keep one for another order. */
export function CartGifts({ gifts, onLater, onUse }: { gifts: GiftOffer[]; onLater?: (id: number) => void; onUse?: (id: number) => void }) {
  if (!gifts.length) return null;
  const button = "h-9 shrink-0 rounded-lg px-3 text-sm font-bold";
  return (
    <section className="divide-y divide-line rounded-2xl bg-white px-4" aria-label="Your spin gifts">
      {gifts.map((g) => {
        const on = g.state === "applied";
        const Icon = g.kind === "free_delivery" ? Bike : Gift;
        return (
          <div key={g.id} className="flex items-center gap-3 py-4">
            <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", on ? "bg-brand-600 text-white" : "bg-[#fff0c7] text-[#8a5a00]")}><Icon className="size-6" aria-hidden /></span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-sm font-bold">{g.state === "add" ? `Add ${inr(g.gap)} more to use your gift` : `Your spin gift: ${giftName(g).replace("Free", "free")}`}</span>
              <span className="mt-0.5 block text-xs text-ink-3">{on ? "Applied" : g.state === "add" ? `${giftName(g)} from the wheel` : "Kept for later"}. Ends {giftDay(g.expiresAt)}</span>
            </span>
            {on && onLater && <button type="button" onClick={() => onLater(g.id)} className={cn(button, "text-ink-2 hover:bg-bg-2")}>Use later</button>}
            {g.state === "later" && onUse && <button type="button" onClick={() => onUse(g.id)} className={cn(button, "border border-brand-600 text-brand-700 hover:bg-brand-50")}>Use</button>}
          </div>
        );
      })}
    </section>
  );
}
