"use client";
import { cn, inr } from "@/lib/utils";
import type { Quote } from "@medical/core";
import { ChevronRight, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useCart } from "./cart-context";
import { openCart } from "./cart-panel";
import { api } from "./fetcher";

const HIDDEN = ["/login", "/cart", "/checkout", "/pay", "/medicine/"];

/** Mini cart that floats above the page: pictures of the items, the total, and how far free delivery is. */
export function CartBar({ freeAbove }: { freeAbove: number }) {
  const { items, count } = useCart();
  const path = usePathname();
  const hidden = !count || HIDDEN.some((p) => path.startsWith(p));
  const lines = useMemo(() => Object.entries(items).map(([id, qty]) => ({ productId: Number(id), qty })), [items]);
  const key = JSON.stringify(lines);
  // The cart can be known before this part of the page is hydrated; the server never draws the bar.
  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false);
  // Another delivery place can mean another pharmacy, price and message.
  const [place, setPlace] = useState(0);
  useEffect(() => {
    const changed = () => setPlace((n) => n + 1);
    window.addEventListener("location-changed", changed);
    return () => window.removeEventListener("location-changed", changed);
  }, []);
  const [quote, setQuote] = useState<{ key: string; q: Quote } | null>(null);

  // The same price as in the cart itself. The last total stays (dimmed) until the new one is there.
  useEffect(() => {
    if (hidden) return;
    let current = true;
    const t = setTimeout(() => {
      void api<Quote>("/api/v1/checkout/quote", { body: { items: JSON.parse(key) } })
        .then((q) => { if (current) setQuote({ key, q }); })
        .catch(() => {});
    }, 250);
    return () => { current = false; clearTimeout(t); };
  }, [key, hidden, place]);

  if (hidden || !hydrated) return null;
  const q = quote?.q;
  const fresh = quote?.key === key;
  const goods = q?.totals ? Number(q.totals.itemsTotal) : null; // decides about free delivery
  const total = q?.totals ? Number(q.totals.itemsTotal) - Number(q.totals.discount) : null;
  const saved = q?.totals ? Number(q.totals.savings) + Number(q.totals.deliverySaved) : 0;
  const pictures = (q?.lines ?? []).filter((l) => items[l.productId]).slice(-3);
  // While a surge charge applies, delivery is not free above the amount.
  const goal = freeAbove > 0 && !q?.surge && goods !== null ? freeAbove : 0;
  const missing = goal ? Math.max(0, goal - goods!) : 0;
  const strip = q && !q.serviceable ? q.reason : missing > 0 ? <>Add <b>{inr(Math.ceil(missing))}</b> more for free delivery</> : null;
  const n = `${count} item${count > 1 ? "s" : ""}`;

  return (
    <Link
      href="/cart"
      onClick={(e) => { e.preventDefault(); openCart(); }}
      aria-haspopup="dialog"
      data-cart-target="bar"
      aria-label={`View cart, ${n}${total !== null ? `, ${inr(total)}` : ""}${saved > 0 ? `, you save ${inr(saved)}` : ""}`}
      className="cart-bar-enter group fixed inset-x-3 bottom-[calc(var(--bottom-nav-h)+var(--safe-bottom)+10px)] z-[45] overflow-hidden rounded-2xl bg-gradient-to-r from-[#0b4a2e] to-[#15804a] text-white shadow-[0_10px_30px_rgb(8_50_30/0.35)] ring-1 ring-white/10 md:inset-x-auto md:bottom-6 md:right-6 md:w-[430px]"
    >
      {strip && <span className="block truncate bg-[#ffe58f] px-3 py-1 text-center text-xs font-semibold text-[#5c3d00]">{strip}</span>}
      <span className="flex items-center gap-3 p-2.5 md:p-3">
        <span data-cart-spot className="relative flex shrink-0 items-center">
          {pictures.length ? (
            pictures.map((l, i) => (
              <span key={l.productId} className={cn("cart-pic-enter grid size-10 place-items-center overflow-hidden rounded-full border-2 border-white bg-white text-sm font-extrabold text-brand-700", i > 0 && "-ml-4 max-[389px]:ml-0", i < pictures.length - 2 && "max-md:hidden", i === pictures.length - 2 && "max-md:ml-0 max-[389px]:hidden")}>
                {/* eslint-disable-next-line @next/next/no-img-element -- dynamic product image */}
                {l.imageUrl ? <img src={l.imageUrl} alt="" className="size-full scale-110 object-contain" /> : l.name[0]}
              </span>
            ))
          ) : (
            <span className="grid size-10 place-items-center rounded-full bg-white/15"><ShoppingCart className="size-5" aria-hidden /></span>
          )}
          <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#ffd25e] px-1 text-[11px] font-extrabold text-[#3d2900]">{count}</span>
        </span>
        {/* Same style as the payment button in the cart */}
        <span className="min-w-0 flex-1 leading-tight">
          {total !== null ? (
            <span className={cn("flex flex-wrap items-baseline gap-x-1.5 transition-opacity", !fresh && "opacity-60")}>
              <b className="whitespace-nowrap text-lg max-[359px]:text-base">{inr(total)}</b>
              {saved > 0 && <s className="whitespace-nowrap text-[13px] opacity-75">{inr(total + saved)}</s>}
            </span>
          ) : (
            <b className="text-[15px]">{n}</b>
          )}
          {saved > 0 ? <span className="mt-0.5 block whitespace-nowrap text-xs font-bold text-[#ffe08a]">You save {inr(saved)}</span> : total !== null && <span className="mt-0.5 block text-xs opacity-85">{n}</span>}
        </span>
        <span className="flex h-10 shrink-0 items-center gap-0.5 rounded-xl bg-white pl-3.5 pr-2 text-sm font-bold text-brand-700 transition-transform group-active:scale-95">
          <span className="max-[359px]:hidden">View cart</span><span className="hidden max-[359px]:inline">Cart</span> <ChevronRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
        </span>
      </span>
      {missing > 0 && (
        <span className="block h-1 bg-white/20" aria-hidden>
          <span className="block h-full rounded-r-full bg-[#ffd25e] transition-[width] duration-500" style={{ width: `${Math.min(100, (goods! / goal) * 100)}%` }} />
        </span>
      )}
    </Link>
  );
}
