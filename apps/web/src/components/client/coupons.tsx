"use client";
import { cn, inr } from "@/lib/utils";
import type { CouponOffer } from "@medical/core";
import { ArrowLeft, BadgePercent, Check, ChevronRight, IndianRupee, TicketPercent } from "lucide-react";
import { useState } from "react";

const title = (c: CouponOffer) => (c.type === "flat" ? `Flat ${inr(Number(c.value))} OFF` : `Get ${Number(c.value)}% OFF${c.maxDiscount ? ` up to ${inr(Number(c.maxDiscount))}` : ""}`);
const usable = (c: CouponOffer) => Number(c.gap) === 0 && Number(c.discount) > 0;

/** Row in the cart: the applied coupon, or the best one with a button to use it, and the way to all coupons. */
export function CouponRow({ offers, applied, error, saved, refillWins, giftWins, onApply, onRemove, onSeeAll }: { offers: CouponOffer[]; applied: string | null; error?: string; saved: number; refillWins: boolean; giftWins?: boolean; onApply: (code: string) => void; onRemove: () => void; onSeeAll: () => void }) {
  const best = offers.find(usable);
  const next = best ? null : offers.find((c) => Number(c.gap) > 0);
  const button = "h-9 shrink-0 rounded-lg px-4 text-sm font-bold";
  return (
    <section className="overflow-hidden rounded-2xl bg-white">
      <div className="flex items-center gap-3 p-4">
        <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", applied && !error ? "bg-brand-600 text-white" : "bg-[#e8f1fd] text-[#2563c9]")}>{applied && !error ? <Check className="size-6" aria-hidden /> : <TicketPercent className="size-6" aria-hidden />}</span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-sm font-bold">
            {applied ? (error ? `${applied} can't be used` : refillWins || giftWins ? `${applied} added` : `${applied} applied`) : best ? `Save ${inr(best.discount)} with ${best.code}` : next ? `Add ${inr(next.gap)} more to use ${next.code}` : "Have a coupon code?"}
          </span>
          <span className={cn("mt-0.5 block text-xs", error && applied ? "text-danger" : "text-ink-3")}>
            {applied ? (error ? error : refillWins ? "Your refill discount is higher than this coupon, so you get the refill discount." : giftWins ? "Your spin gift takes off more, so you get the gift." : saved > 0 ? `You save ${inr(saved)} with this coupon` : "") : (best ?? next)?.description ?? "Enter it to get your discount"}
          </span>
        </span>
        {applied ? (
          <button type="button" onClick={onRemove} className={cn(button, "text-danger hover:bg-danger/5")}>Remove</button>
        ) : best ? (
          <button type="button" onClick={() => onApply(best.code)} className={cn(button, "border border-brand-600 text-brand-700 hover:bg-brand-50")}>Apply</button>
        ) : null}
      </div>
      <button type="button" onClick={onSeeAll} className="flex w-full items-center justify-center gap-1 border-t border-dashed border-line py-3 text-sm font-semibold text-ink-2 hover:bg-bg-2">
        {offers.length ? `See all coupons (${offers.length})` : "Enter a coupon code"} <ChevronRight className="size-4" aria-hidden />
      </button>
    </section>
  );
}

/** All coupons, in place of the cart while it is open. */
export function CouponList({ offers, applied, onApply, onBack }: { offers: CouponOffer[]; applied: string | null; onApply: (code: string) => void; onBack: () => void }) {
  const [code, setCode] = useState("");
  const typed = code.trim().toUpperCase();
  return (
    <>
      <div className="flex shrink-0 items-center gap-3 border-b border-line bg-white px-4 py-3.5">
        <button type="button" onClick={onBack} autoFocus className="grid size-9 place-items-center rounded-full hover:bg-bg-2" aria-label="Back to cart"><ArrowLeft className="size-5" /></button>
        <h2 className="text-lg font-bold">Coupons</h2>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 md:p-4">
        <form className="flex items-center gap-2 rounded-2xl bg-white p-2.5 pl-4 has-[input:focus]:ring-2 has-[input:focus]:ring-brand-500" onSubmit={(e) => { e.preventDefault(); if (typed) onApply(typed); }}>
          <input value={code} onChange={(e) => setCode(e.target.value)} maxLength={30} autoCapitalize="characters" placeholder="Type coupon code here" aria-label="Coupon code" className="h-10 min-w-0 flex-1 bg-transparent text-base uppercase outline-none placeholder:normal-case md:text-sm" />
          <button disabled={!typed} className="h-10 rounded-lg bg-brand-600 px-5 text-sm font-bold text-white disabled:bg-[#aeb7b2]">Apply</button>
        </form>
        {offers.length > 0 && <h3 className="px-1 pt-2 text-sm font-bold text-ink-2">Offers for you</h3>}
        <ul className="space-y-3">
          {offers.map((c, i) => <Ticket key={c.code} c={c} best={i === 0 && usable(c)} applied={applied === c.code} onApply={() => onApply(c.code)} />)}
        </ul>
        {!offers.length && <p className="py-10 text-center text-sm text-ink-3">No offers right now. If you have a code, enter it above.</p>}
      </div>
    </>
  );
}

function Ticket({ c, best, applied, onApply }: { c: CouponOffer; best: boolean; applied: boolean; onApply: () => void }) {
  const [more, setMore] = useState(false);
  const can = usable(c);
  const terms = [
    Number(c.minOrder) > 0 ? `For orders of ${inr(Number(c.minOrder))} or more` : "No minimum order",
    ...(c.maxDiscount ? [`Maximum discount is ${inr(Number(c.maxDiscount))}`] : []),
    ...(c.validTo ? [`Valid until ${new Date(c.validTo).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`] : []),
    "One coupon per order. If you also have a refill discount or a spin gift, you get the highest one.",
  ];
  return (
    <li className={cn("relative rounded-2xl bg-white ring-1", applied || best ? "ring-brand-500" : "ring-transparent")}>
      {best && !applied && <span className="absolute -top-2 left-4 rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">Best offer</span>}
      <div className="flex items-center gap-3 p-4">
        <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", c.type === "flat" ? "bg-[#fff0c7] text-[#8a5a00]" : "bg-[#e0f4e9] text-brand-700")}>{c.type === "flat" ? <IndianRupee className="size-5" aria-hidden /> : <BadgePercent className="size-6" aria-hidden />}</span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block font-bold">{title(c)}</span>
          <span className="mt-1 block text-[13px] text-ink-2">Use code <b>{c.code}</b></span>
        </span>
        <button type="button" onClick={onApply} disabled={!can || applied} className={cn("h-10 shrink-0 rounded-lg px-4 text-sm font-bold text-white", applied ? "bg-brand-700" : can ? "bg-brand-600 hover:bg-brand-700" : "bg-[#aeb7b2]")}>{applied ? "Applied" : "Apply"}</button>
      </div>
      {/* Ticket cut-outs */}
      <div className="relative mx-3 border-t border-dashed border-line" aria-hidden>
        <span className="absolute -left-[19px] -top-2 size-4 rounded-full bg-[#f4f6fb]" /><span className="absolute -right-[19px] -top-2 size-4 rounded-full bg-[#f4f6fb]" />
      </div>
      <div className="px-4 pb-3.5 pt-3 text-[13px] text-ink-2">
        <p className={cn("font-semibold", can ? "text-brand-700" : "text-[#8a5a00]")}>{can ? `You save ${inr(c.discount)} on this order` : `Add items worth ${inr(c.gap)} more to use this offer`}</p>
        {c.description && <p className="mt-1">{c.description}</p>}
        {more && <ul className="mt-2 list-disc space-y-1 pl-4 text-ink-3">{terms.map((x) => <li key={x}>{x}</li>)}</ul>}
        <button type="button" onClick={() => setMore(!more)} aria-expanded={more} className="mt-1.5 font-semibold text-ink-3 hover:text-ink">{more ? "− Read less" : "+ Read more"}</button>
      </div>
    </li>
  );
}
