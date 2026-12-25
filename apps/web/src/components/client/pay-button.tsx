import { cn, inr } from "@/lib/utils";
import type { Quote } from "@medical/core";
import { ChevronRight } from "lucide-react";

type Totals = NonNullable<Quote["totals"]>;

/** Everything the customer saves: below MRP, coupon or refill discount, and free delivery. */
export const totalSavings = (t: Totals) => Number(t.savings) + Number(t.deliverySaved);

/** Big button at the end of the cart and of checkout: what to pay, the price before savings, and what is saved. */
export function PayButton({ totals, label, className, ...rest }: { totals?: Totals | null; label: string } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children">) {
  const saved = totals ? totalSavings(totals) : 0;
  return (
    <button type="button" {...rest} className={cn("@container block w-full rounded-xl bg-brand-600 text-white transition hover:bg-brand-700 active:scale-[0.99] disabled:opacity-50", className)}>
      <span className="flex items-center justify-between gap-2 px-4 py-2.5 @max-[310px]:px-2.5">
        <span className="min-w-0 text-left leading-tight">
          {/* A long price goes on two lines instead of pushing the label out. */}
          <span className="flex flex-wrap items-baseline gap-x-1.5">
            <b className="whitespace-nowrap text-lg @max-[310px]:text-base">{totals ? inr(totals.total) : "—"}</b>
            {saved > 0 && <s className="whitespace-nowrap text-[13px] opacity-75"><span className="sr-only">instead of </span>{inr(Number(totals!.total) + saved)}</s>}
          </span>
          {saved > 0 ? <span className="mt-0.5 block whitespace-nowrap text-xs font-bold text-[#ffe08a]">You save {inr(saved)}</span> : <span className="mt-0.5 block text-[11px] font-medium uppercase tracking-wide opacity-90">Total</span>}
        </span>
        <span className="flex shrink-0 items-center gap-0.5 text-[15px] font-bold @max-[310px]:text-[13px]">{label} <ChevronRight className="size-5 @max-[310px]:size-4" aria-hidden /></span>
      </span>
    </button>
  );
}
