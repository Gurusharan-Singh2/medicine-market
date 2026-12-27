"use client";
import { cn, inr } from "@/lib/utils";
import type { Quote } from "@medical/core";
import { Bike, Heart, HeartHandshake, Info, ReceiptText, ShoppingBag, ShoppingBasket, Tag, Zap } from "lucide-react";
import { useState, type ReactNode } from "react";
import { totalSavings } from "./pay-button";

function InfoTip({ text }: { text: string }) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative inline-flex">
      <button type="button" onClick={() => setShow((s) => !s)} onBlur={() => setShow(false)} className="text-ink-3 hover:text-ink" aria-label="More info">
        <Info className="size-3.5" />
      </button>
      {show && <span className="absolute bottom-6 left-1/2 z-10 w-56 -translate-x-1/2 rounded-lg bg-ink px-3 py-2 text-xs font-normal leading-snug text-white shadow-lg">{text}</span>}
    </span>
  );
}

function BillRow({ icon, label, info, children, strong }: { icon?: ReactNode; label: ReactNode; info?: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 py-1.5", strong ? "pt-3 text-base font-bold text-ink" : "text-sm text-ink-2")}>
      <span className="flex items-center gap-2.5">
        {icon && <span className="text-ink-2 [&_svg]:size-4">{icon}</span>}
        {label}
        {info && <InfoTip text={info} />}
      </span>
      <span className="whitespace-nowrap text-right">{children}</span>
    </div>
  );
}

/** Bill details with the savings below, the same in the cart and at checkout. */
export function Bill({ t, refillPct }: { t: NonNullable<Quote["totals"]>; refillPct?: number }) {
  const mrpSaved = Number(t.mrpTotal) - Number(t.itemsTotal);
  const delivery = Number(t.deliveryFee) - Number(t.surgeFee);
  const deliverySaved = Number(t.deliverySaved);
  const saved = totalSavings(t);
  const was = "mr-1.5 text-xs text-danger line-through";
  return (
    <section className="overflow-hidden rounded-2xl bg-white">
      <div className="p-4">
        <h3 className="mb-1 text-base font-bold">Bill details</h3>
        <BillRow icon={<ReceiptText />} label={<>Items total {mrpSaved > 0 && <span className="rounded-md bg-[#e8f1fd] px-1.5 py-0.5 text-[11px] font-bold text-[#2563c9]">Saved {inr(mrpSaved)}</span>}</>}>
          {mrpSaved > 0 && <span className={was}>{inr(t.mrpTotal)}</span>}
          {inr(t.itemsTotal)}
        </BillRow>
        {Number(t.discount) > 0 && <BillRow icon={<Tag />} label={t.discountKind === "refill" ? `Refill discount${refillPct ? ` (${refillPct}%)` : ""}` : t.discountKind === "gift" ? "Spin gift" : "Coupon discount"}><span className="text-brand-600">− {inr(t.discount)}</span></BillRow>}
        <BillRow icon={<Bike />} label="Delivery charge" info="Based on the road distance from the pharmacy to you. Free above the free-delivery order value or with a free delivery gift.">
          {deliverySaved > 0 && <span className={was}>{inr(deliverySaved)}</span>}
          {delivery > 0 ? inr(delivery) : <span className="font-semibold text-brand-600">FREE</span>}
        </BillRow>
        {Number(t.surgeFee) > 0 && <BillRow icon={<Zap />} label="Surge charge" info={Number(t.surgeGap) > 0 ? `Added while demand is high. Add items worth ₹${Math.ceil(Number(t.surgeGap))} more to remove it.` : "Added to every order while demand is high."}>{inr(t.surgeFee)}</BillRow>}
        {Number(t.smallCartFee) > 0 && <BillRow icon={<ShoppingBasket />} label="Small cart charge" info={`Added to orders below ₹${(Number(t.itemsTotal) + Number(t.smallCartGap)).toFixed(0)}. Add items worth ₹${Number(t.smallCartGap).toFixed(0)} more to remove it.`}>{inr(t.smallCartFee)}</BillRow>}
        <BillRow icon={<ShoppingBag />} label="Platform fee" info="Covers secure payments, pharmacist verification and order support. Includes GST.">{inr(t.platformFee)}</BillRow>
        {Number(t.tip) > 0 && <BillRow icon={<Heart />} label="Delivery partner tip">{inr(t.tip)}</BillRow>}
        {Number(t.donation) > 0 && <BillRow icon={<HeartHandshake />} label="Donation">{inr(t.donation)}</BillRow>}
        <div className="mt-1 border-t border-line">
          <BillRow label="Grand total" strong info={`Prices include GST of ${inr(t.taxIncluded)}.`}>{inr(t.total)}</BillRow>
        </div>
        {Number(t.surgeGap) > 0 && <p className="mt-2 rounded-lg bg-[#fff0c7] px-3 py-2 text-xs font-semibold text-[#7a4500]">Add items worth {inr(t.surgeGap)} more to avoid the {inr(t.surgeFee)} surge charge</p>}
        {Number(t.smallCartGap) > 0 && <p className="mt-2 rounded-lg bg-warn-bg px-3 py-2 text-xs font-semibold text-warn">Add items worth {inr(t.smallCartGap)} more to save the {inr(t.smallCartFee)} small cart charge</p>}
      </div>
      {saved > 0 && (
        <div className="bg-[#e8f1fd]">
          {/* Torn edge between the bill and the savings */}
          <div className="h-2" style={{ background: "radial-gradient(circle at 8px 0, #fff 6.5px, transparent 7px) repeat-x", backgroundSize: "16px 8px" }} aria-hidden />
          <div className="px-4 pb-3 pt-1">
            <p className="flex justify-between text-[15px] font-bold text-[#2563c9]"><span>Your total savings</span><span>{inr(saved)}</span></p>
            {deliverySaved > 0 && <p className="text-xs text-ink-2">Includes {inr(deliverySaved)} through free delivery</p>}
          </div>
        </div>
      )}
    </section>
  );
}
