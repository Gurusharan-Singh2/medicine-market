"use client";
import { ORDER_MESSAGES, ORDER_SHORT, orderStep } from "@/lib/order-status";
import { cn } from "@/lib/utils";
import { Bike, Check, ChevronRight, Clock, Package, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { isOrdering } from "./footer-gate";
import { dismissOrder, isFinished, refreshOrders, setOrderUser, useLiveOrders, useOrderStatus } from "./live-orders";

const isBad = (status: string) => ["cancelled", "returned_to_vendor", "delivery_failed"].includes(status);

/** The running order on every page of the shop. It updates by itself and opens the order page. */
export function OrderBar({ userId }: { userId: number | null }) {
  const path = usePathname();
  const orders = useLiveOrders();
  useEffect(() => setOrderUser(userId), [userId]);
  // The order pages must be right at once, for example after placing an order.
  useEffect(() => refreshOrders(path.startsWith("/account/orders") ? 0 : 30_000), [path]);
  useEffect(() => {
    const seen = () => { if (!document.hidden) refreshOrders(3000); };
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("online", seen);
    return () => { document.removeEventListener("visibilitychange", seen); window.removeEventListener("online", seen); };
  }, []);

  if (!orders.length || isOrdering(path) || path === "/login" || path.startsWith("/medicine/") || path.startsWith("/account/orders")) return null;
  // The order that is closest to the door first.
  const o = [...orders].sort((a, b) => Number(isFinished(a.status)) - Number(isFinished(b.status)) || orderStep(b.status) - orderStep(a.status))[0]!;
  const more = orders.length - 1;
  const [title, sub] = o.status === "rx_review" && Number(o.consult) ? ["A doctor will call you", ""] : o.status === "pending_payment" ? ["Checking your payment", "Your order is confirmed after that"] : (ORDER_MESSAGES[o.status] ?? ["Your order", ""]);
  const step = orderStep(o.status);
  const bad = isBad(o.status);
  const Icon = bad ? X : step === 4 ? Check : step === 3 ? Bike : step > 0 ? Package : Clock;
  const eta = (step === 1 || step === 2) && o.etaMins;
  return (
    <div className="order-bar cart-bar-enter relative overflow-hidden rounded-2xl bg-white text-ink shadow-[0_10px_30px_rgb(8_50_30/0.22)] ring-1 ring-line">
      <Link href={more ? "/account/orders" : `/account/orders/${o.code}`} className="flex items-center gap-3 p-2.5 pr-3">
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", bad ? "bg-danger-bg text-danger" : "bg-brand-50 text-brand-600")}><Icon className="size-5 stroke-[2.25]" aria-hidden /></span>
        <span className="min-w-0 flex-1 leading-tight" role="status">
          <b className="block truncate text-[15px]">{title}</b>
          <span className="mt-0.5 block truncate text-xs text-ink-3">{more ? `+${more} more ${more > 1 ? "orders" : "order"}` : o.status === "rx_review" && Number(o.consult) ? "Keep your phone near" : ORDER_SHORT[o.status] ?? (sub || `Order #${o.code}`)}</span>
        </span>
        {eta ? <span className="shrink-0 text-right leading-tight"><span className="block text-[11px] text-ink-3">Arriving in</span><b className="text-[15px]">~{eta} min</b></span> : null}
        {isFinished(o.status) ? <span className="w-7" /> : <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden />}
      </Link>
      {isFinished(o.status) && <button type="button" onClick={() => dismissOrder(o.code, o.status)} aria-label="Hide this order" className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:text-ink"><X className="size-4" /></button>}
      {!bad && (
        <span className="flex gap-1 px-2.5 pb-2.5" aria-hidden>
          {[1, 2, 3, 4].map((n) => <span key={n} className={cn("h-1 flex-1 rounded-full transition-colors duration-500", n <= step ? "bg-brand-600" : "bg-line")} />)}
        </span>
      )}
    </div>
  );
}

/** Icon or headline of a row in "My orders". It follows the live status once that differs from what the page was made with. */
export function OrderState({ code, status, part, children }: { code: string; status: string; part: "icon" | "text"; children?: ReactNode }) {
  const now = useOrderStatus(code) ?? status;
  if (part === "text") return <span className="block font-bold sm:text-lg">{now === status ? children : (ORDER_MESSAGES[now]?.[0] ?? children)}</span>;
  const bad = isBad(now);
  const Icon = now === "delivered" ? Check : bad ? X : Clock;
  return <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", now === "delivered" ? "bg-brand-50 text-brand-600" : bad ? "bg-danger-bg text-danger" : "bg-warn-bg text-warn")}><Icon className="size-5 stroke-[2.5]" /></span>;
}
