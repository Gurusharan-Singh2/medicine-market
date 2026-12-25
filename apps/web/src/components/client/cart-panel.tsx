"use client";
import { AddToCart } from "@/components/client/add-to-cart";
import { useCart } from "@/components/client/cart-context";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { ProductThumb } from "@/components/shop/product-card";
import { cn, inr } from "@/lib/utils";
import type { Quote } from "@medical/core";
import { ArrowLeft, Bike, Clock, HeartHandshake, ChevronRight, FileText, Heart, HandCoins, Info, MapPin, Pencil, ReceiptText, Share2, ShoppingBag, ShoppingBasket, Sparkles, Tag, Timer, X, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const TIPS = [
  { v: 20, icon: HandCoins },
  { v: 30, icon: Sparkles },
  { v: 50, icon: Heart },
] as const;

/** Opens the mini cart drawer from anywhere (header button, cart pill, bottom nav). */
export const openCart = () => window.dispatchEvent(new Event("open-cart"));

/** Slide-in mini cart (right drawer on desktop, full screen on phones). */
export function CartDrawer() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const h = () => setOpen(true);
    window.addEventListener("open-cart", h);
    return () => window.removeEventListener("open-cart", h);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[55] flex justify-end bg-black/50" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label="My cart">
      <div className="drawer-enter flex h-full w-full flex-col bg-[#f4f6fb] md:w-[440px]" onClick={(e) => e.stopPropagation()}>
        <CartPanel onClose={() => setOpen(false)} />
      </div>
    </div>,
    document.body,
  );
}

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

function BillRow({ icon, label, info, children, strong }: { icon?: ReactNode; label: string; info?: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between py-1.5", strong ? "pt-3 text-base font-bold text-ink" : "text-sm text-ink-2")}>
      <span className="flex items-center gap-2.5">
        {icon && <span className="text-ink-2 [&_svg]:size-4">{icon}</span>}
        {label}
        {info && <InfoTip text={info} />}
      </span>
      <span className="text-right">{children}</span>
    </div>
  );
}

/** Cart contents, bill, tip and checkout footer — used by the drawer and the /cart page. */
export function CartPanel({ onClose, page }: { onClose?: () => void; page?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const { items, ready, setQty } = useCart();
  const [q, setQ] = useState<Quote | null>(null);
  const [tip, setTip] = useState(0);
  const [donate, setDonate] = useState(false);
  const [customTip, setCustomTip] = useState<string | null>(null);
  const [couponOpen, setCouponOpen] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [applied, setApplied] = useState<string | null>(null);
  const [loc, setLoc] = useState<{ ok: boolean; label: string; user: boolean }>({ ok: false, label: "", user: false });
  const lines = useMemo(() => Object.entries(items).map(([id, qty]) => ({ productId: Number(id), qty })), [items]);
  const key = JSON.stringify(lines) + applied + tip + donate;

  useEffect(() => {
    const d = document.documentElement.dataset;
    setLoc({ ok: d.loc === "ok", label: d.locLabel ?? "", user: d.user === "1" });
  }, []);

  useEffect(() => {
    if (!lines.length) return setQ(null);
    const t = setTimeout(() => void api<Quote>("/api/v1/checkout/quote", { body: { items: lines, couponCode: applied, tip, donate } }).then(setQ).catch(() => setQ(null)), 150);
    return () => clearTimeout(t);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => (onClose ? onClose() : router.back());
  const itemCount = lines.reduce((a, l) => a + l.qty, 0);
  const t = q?.totals;

  async function share() {
    const url = `${location.origin}/cart?add=${lines.map((l) => `${l.productId}:${l.qty}`).join(",")}`;
    try {
      if (navigator.share) await navigator.share({ title: "My cart", text: "Here's my cart", url });
      else {
        await navigator.clipboard.writeText(url);
        toast("Cart link copied");
      }
    } catch {
      /* share sheet dismissed */
    }
  }

  function proceed() {
    if (!loc.ok) {
      onClose?.();
      return window.dispatchEvent(new Event("open-location"));
    }
    const qs = new URLSearchParams();
    if (applied) qs.set("coupon", applied);
    if (tip) qs.set("tip", String(tip));
    if (donate && q?.donationOffer) qs.set("donate", "1");
    const dest = `/checkout${qs.size ? `?${qs}` : ""}`;
    onClose?.();
    router.push(loc.user ? dest : `/login?next=${encodeURIComponent(dest)}`);
  }

  const header = (
    <div className="flex shrink-0 items-center justify-between border-b border-line bg-white px-4 py-3.5">
      <div className="flex items-center gap-3">
        <button onClick={close} className="grid size-9 place-items-center rounded-full hover:bg-bg-2" aria-label={onClose ? "Close cart" : "Back"}>
          <ArrowLeft className="size-5" />
        </button>
        <h2 className="text-lg font-bold">My Cart</h2>
      </div>
      {lines.length > 0 && (
        <button onClick={share} className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold text-brand-600 hover:bg-brand-50">
          <Share2 className="size-4" /> Share
        </button>
      )}
    </div>
  );

  if (!ready) return <div className={cn("flex flex-col", page ? "" : "h-full")}>{header}<div className="m-4 h-40 animate-pulse rounded-2xl bg-white" /></div>;

  if (!lines.length)
    return (
      <div className={cn("flex flex-col", page ? "min-h-[60vh]" : "h-full")}>
        {header}
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <span className="mb-4 grid size-20 place-items-center rounded-full bg-white text-brand-600"><ShoppingBasket className="size-9" /></span>
          <p className="text-lg font-bold">Your cart is empty</p>
          <p className="mt-1 text-sm text-ink-3">Add medicines and health products to get started.</p>
          <Link href="/medicines" onClick={onClose} className="mt-5 rounded-xl bg-brand-600 px-6 py-3 font-semibold text-white">Browse medicines</Link>
        </div>
      </div>
    );

  const mrpSaved = t ? Number(t.mrpTotal) - Number(t.itemsTotal) : 0;
  const shown = q?.lines ?? lines.map((l) => ({ ...l, name: "…", slug: "", packSize: "", mrp: "0", unitPrice: null as string | null, rxRequired: false, available: true, imageUrl: null as string | null }));

  return (
    <div className={cn("flex flex-col", page ? "" : "h-full")}>
      {header}
      <div className={cn("space-y-3 p-3 md:p-4", page ? "" : "min-h-0 flex-1 overflow-y-auto")}>
        {q?.paused && <PausedNotice title={q.paused.title} text={q.paused.text} />}
        {/* Delivery + items */}
        <section className="rounded-2xl bg-white p-4">
          <div className="mb-3 flex items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-bg-2 text-brand-600"><Timer className="size-6" /></span>
            <div>
              <h3 className="text-base font-bold">{q?.paused ? "Not delivering right now" : q?.vendorPreview ? `Delivery in ${q.vendorPreview.etaMins} minutes` : q && !q.serviceable ? "Delivery not available" : "Checking delivery…"}</h3>
              <p className="text-sm text-ink-3">Shipment of {itemCount} item{itemCount > 1 ? "s" : ""}</p>
            </div>
          </div>
          {q && !q.serviceable && (
            <div className="mb-3 rounded-xl bg-warn-bg p-3 text-sm text-warn">
              {q.reason}{" "}
              <button className="font-semibold underline" onClick={() => { onClose?.(); window.dispatchEvent(new Event("open-location")); }}>Change location</button>
            </div>
          )}
          <ul className="divide-y divide-line">
            {shown.map((l) => (
              <li key={l.productId} className="flex items-center gap-3 py-3">
                <Link href={l.slug ? `/medicine/${l.slug}` : "#"} onClick={onClose} className="w-[68px] shrink-0 overflow-hidden rounded-xl border border-line p-1">
                  {l.imageUrl ? <img src={l.imageUrl} alt="" className="h-14 w-full object-contain" /> : <ProductThumb name={l.name} form="Tablet" className="h-14" />}
                </Link>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-medium leading-snug">{l.name}</p>
                  <p className="text-xs text-ink-3">
                    {l.packSize} {l.rxRequired && <span className="ml-1 rounded bg-warn-bg px-1 font-semibold text-warn">Rx</span>}
                  </p>
                  <p className="mt-0.5 text-sm">
                    {l.unitPrice ? (
                      <>
                        <b>{inr(Number(l.unitPrice) * l.qty)}</b>{" "}
                        {Number(l.unitPrice) < Number(l.mrp) && <span className="text-xs text-ink-3 line-through">{inr(Number(l.mrp) * l.qty)}</span>}
                      </>
                    ) : (
                      q && <span className="text-xs font-medium text-danger">Not available nearby · <button className="underline" onClick={() => setQty(l.productId, 0)}>Remove</button></span>
                    )}
                  </p>
                </div>
                <AddToCart productId={l.productId} className="h-9 min-w-[84px]" />
              </li>
            ))}
          </ul>
          {q?.rxRequired && (
            <p className="mt-1 flex gap-2 rounded-xl bg-warn-bg p-3 text-xs text-warn">
              <FileText className="size-4 shrink-0" /> Prescription medicines in your cart. Attach a prescription at checkout; a pharmacist verifies it before dispatch.
            </p>
          )}
        </section>

        {/* Coupon */}
        <section className="rounded-2xl bg-white">
          <button onClick={() => setCouponOpen((o) => !o)} className="flex w-full items-center gap-3 p-4 text-left">
            <Tag className="size-5 text-brand-600" />
            <span className="flex-1 text-sm font-semibold">{applied && !q?.couponError ? `Coupon ${applied} applied` : "Apply coupon"}</span>
            {applied ? (
              <span role="button" onClick={(e) => { e.stopPropagation(); setApplied(null); setCoupon(""); }} className="text-xs font-semibold text-danger">Remove</span>
            ) : (
              <ChevronRight className={cn("size-4 text-ink-3 transition", couponOpen && "rotate-90")} />
            )}
          </button>
          {couponOpen && !applied && (
            <form className="flex gap-2 px-4 pb-4" onSubmit={(e) => { e.preventDefault(); setApplied(coupon.trim().toUpperCase() || null); }}>
              <input value={coupon} onChange={(e) => setCoupon(e.target.value)} placeholder="Enter coupon code, e.g. HEALTH10" className="h-10 min-w-0 flex-1 rounded-[10px] border border-line px-3 text-sm uppercase focus:border-brand-500 focus:outline-none" />
              <button className="rounded-[10px] border border-brand-600 px-4 text-sm font-semibold text-brand-600">Apply</button>
            </form>
          )}
          {applied && !q?.couponError && t?.discountKind === "refill" && <p className="px-4 pb-3 text-xs text-ink-2">Your refill discount is higher than this coupon, so you get the refill discount.</p>}
          {applied && q?.couponError && <p className="px-4 pb-3 text-xs text-danger">{q.couponError}</p>}
        </section>

        {/* Bill */}
        {t && (
          <section className="rounded-2xl bg-white p-4">
            <h3 className="mb-1 text-base font-bold">Bill details</h3>
            <BillRow icon={<ReceiptText />} label="Items total">
              {mrpSaved > 0 && <span className="mr-1.5 text-xs text-ink-3 line-through">{inr(t.mrpTotal)}</span>}
              {inr(t.itemsTotal)}
            </BillRow>
            {Number(t.discount) > 0 && <BillRow icon={<Tag />} label={t.discountKind === "refill" ? `Refill discount (${q?.refillPct}%)` : "Coupon discount"}><span className="text-brand-600">− {inr(t.discount)}</span></BillRow>}
            <BillRow icon={<Bike />} label="Delivery charge" info="Based on the road distance from the pharmacy to you. Free above the free-delivery order value.">
              {Number(t.deliveryFee) - Number(t.surgeFee) > 0 ? inr(Number(t.deliveryFee) - Number(t.surgeFee)) : <span className="font-semibold text-brand-600">FREE</span>}
            </BillRow>
            {Number(t.surgeFee) > 0 && <BillRow icon={<Zap />} label="Surge charge" info={Number(t.surgeGap) > 0 ? `Added while demand is high. Add items worth ₹${Math.ceil(Number(t.surgeGap))} more to remove it.` : "Added to every order while demand is high."}>{inr(t.surgeFee)}</BillRow>}
            {Number(t.smallCartFee) > 0 && (
              <BillRow icon={<ShoppingBasket />} label="Small cart charge" info={`Added to orders below ₹${(Number(t.itemsTotal) + Number(t.smallCartGap)).toFixed(0)}. Add items worth ₹${Number(t.smallCartGap).toFixed(0)} more to remove it.`}>{inr(t.smallCartFee)}</BillRow>
            )}
            <BillRow icon={<ShoppingBag />} label="Platform fee" info="Covers secure payments, pharmacist verification and order support. Includes GST.">{inr(t.platformFee)}</BillRow>
            {Number(t.tip) > 0 && <BillRow icon={<Heart />} label="Delivery partner tip">{inr(t.tip)}</BillRow>}
            {Number(t.donation) > 0 && <BillRow icon={<HeartHandshake />} label="Donation">{inr(t.donation)}</BillRow>}
            <div className="mt-1 border-t border-line">
              <BillRow label="Grand total" strong info={`Prices include GST of ${inr(t.taxIncluded)}.`}>{inr(t.total)}</BillRow>
            </div>
            {Number(t.surgeGap) > 0 && <p className="mt-2 rounded-lg bg-[#fff0c7] px-3 py-2 text-xs font-semibold text-[#7a4500]">Add items worth {inr(t.surgeGap)} more to avoid the {inr(t.surgeFee)} surge charge</p>}
            {Number(t.smallCartGap) > 0 && (
              <p className="mt-2 rounded-lg bg-warn-bg px-3 py-2 text-xs font-semibold text-warn">Add items worth {inr(t.smallCartGap)} more to save the {inr(t.smallCartFee)} small cart charge</p>
            )}
            {Number(t.savings) > 0 && <p className="mt-2 rounded-lg bg-[#e8f1fd] px-3 py-2 text-xs font-semibold text-[#2563c9]">You are saving {inr(t.savings)} on this order</p>}
          </section>
        )}

        {/* Donation */}
        {q?.donationOffer && <DonationCard offer={q.donationOffer} checked={donate} onChange={setDonate} />}

        {/* Tip */}
        <section className="rounded-2xl bg-white p-4">
          <h3 className="text-base font-bold">Tip your delivery partner</h3>
          <p className="mb-3 mt-1 text-sm text-ink-3">Your kindness means a lot! 100% of your tip goes directly to your delivery partner.</p>
          <div className="grid grid-cols-4 gap-2">
            {TIPS.map((x) => (
              <button
                key={x.v}
                onClick={() => { setCustomTip(null); setTip(tip === x.v ? 0 : x.v); }}
                className={cn("flex items-center justify-center gap-1.5 rounded-xl border px-1 py-2.5 text-sm font-semibold", tip === x.v && customTip === null ? "border-brand-600 bg-brand-50 text-brand-700" : "border-line")}
              >
                <x.icon className="size-4 text-[#e2852b]" /> ₹{x.v}
              </button>
            ))}
            <button
              onClick={() => setCustomTip(customTip === null ? "" : null)}
              className={cn("flex items-center justify-center gap-1.5 rounded-xl border px-1 py-2.5 text-sm font-semibold", customTip !== null ? "border-brand-600 bg-brand-50 text-brand-700" : "border-line")}
            >
              <Pencil className="size-4 text-[#e2852b]" /> Custom
            </button>
          </div>
          {customTip !== null && (
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = Math.min(200, Math.max(0, Math.round(Number(customTip) || 0))); setTip(v); }}>
              <input value={customTip} onChange={(e) => setCustomTip(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" placeholder="Enter amount (max ₹200)" className="h-10 min-w-0 flex-1 rounded-[10px] border border-line px-3 text-sm focus:border-brand-500 focus:outline-none" />
              <button className="rounded-[10px] bg-brand-600 px-4 text-sm font-semibold text-white">Add tip</button>
            </form>
          )}
          {tip > 0 && (
            <button onClick={() => { setTip(0); setCustomTip(null); }} className="mt-2 flex items-center gap-1 text-xs font-semibold text-ink-3"><X className="size-3" /> Remove tip</button>
          )}
        </section>

        {/* Policy */}
        <section className="rounded-2xl bg-white p-4">
          <h3 className="text-base font-bold">Cancellation policy</h3>
          <p className="mt-1 text-sm leading-relaxed text-ink-3">You can cancel until your order is packed. Once it is packed or picked up it can&apos;t be cancelled. If a pharmacist rejects your prescription or an order can&apos;t be fulfilled, you get a full refund.</p>
        </section>
      </div>

      {/* Footer */}
      <div className={cn("shrink-0 rounded-t-2xl bg-white shadow-[0_-4px_16px_rgba(0,0,0,0.06)]", page && "pb-safe sticky bottom-0 z-30")}>
        <button onClick={() => { onClose?.(); window.dispatchEvent(new Event("open-location")); }} className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left">
          <MapPin className="size-5 shrink-0 text-ink-2" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold">{loc.ok ? "Delivering to" : "Select delivery location"}</span>
            {loc.ok && <span className="block truncate text-xs text-ink-3">{loc.label}</span>}
          </span>
          <span className="text-sm font-semibold text-brand-600">{loc.ok ? "Change" : "Select"}</span>
        </button>
        <div className="p-3">
          <button
            onClick={proceed}
            disabled={!!q?.paused || (loc.ok && !t)}
            className="flex w-full items-center justify-between rounded-xl bg-brand-600 px-4 py-3 text-white transition hover:bg-brand-700 disabled:opacity-50"
          >
            <span className="text-left">
              <span className="block text-lg font-bold leading-tight">{t ? inr(t.total) : "—"}</span>
              <span className="block text-[11px] font-medium uppercase tracking-wide opacity-90">Total</span>
            </span>
            <span className="flex items-center gap-1 text-base font-semibold">
              {q?.paused ? "Orders are closed" : !loc.ok ? "Select location" : loc.user ? "Proceed to pay" : "Login to proceed"} <ChevronRight className="size-5" />
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

/** Shown in the cart and at checkout while the shop has stopped taking orders. */
export function PausedNotice({ title, text }: { title: string; text: string }) {
  return (
    <section role="status" className="flex gap-3 rounded-2xl bg-[#fde0db] p-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-[#96201a]"><Clock className="size-6" aria-hidden /></span>
      <div>
        <h3 className="font-bold text-[#96201a]">{title}</h3>
        <p className="mt-0.5 text-sm text-ink-2">{text}</p>
      </div>
    </section>
  );
}

/** Opt-in round-up donation (title, text and amount come from Admin settings). */
export function DonationCard({ offer, checked, onChange }: { offer: { title: string; description: string; amount: string }; checked: boolean; onChange: (v: boolean) => void }) {
  const [more, setMore] = useState(false);
  return (
    <section className="rounded-2xl bg-white p-4">
      <label className="flex cursor-pointer items-start gap-3">
        <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-[#fdeee8] text-[#e2552b]"><HeartHandshake className="size-7" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold">{offer.title}</span>
          <span className={cn("block text-sm text-ink-3", !more && "line-clamp-2")}>{offer.description}</span>
          {offer.description.length > 70 && (
            <button type="button" onClick={(e) => { e.preventDefault(); setMore((m) => !m); }} className="text-sm font-semibold text-ink-2">{more ? "show less" : "read more"}</button>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-2 pt-1">
          <span className="font-bold">{inr(offer.amount)}</span>
          <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-[var(--brand-600)]" aria-label={`Donate ${inr(offer.amount)}`} />
        </span>
      </label>
    </section>
  );
}
