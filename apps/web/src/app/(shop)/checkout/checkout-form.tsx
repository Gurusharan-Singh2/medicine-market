"use client";
import { useCart } from "@/components/client/cart-context";
import { api } from "@/components/client/fetcher";
import { Sheet } from "@/components/client/sheet";
import { useToast } from "@/components/client/toast";
import { AddressForm } from "@/components/shop/address-form";
import { Button, Card, LinkButton } from "@/components/ui";
import { cn, inr } from "@/lib/utils";
import { Banknote, ChevronRight, CreditCard, FileText, Landmark, Plus, Smartphone } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Quote } from "@medical/core";
import { Totals } from "../cart/cart-view";
import { DonationCard, PausedNotice } from "@/components/client/cart-panel";

interface Addr { id: number; label: string; text: string; lat: number; lng: number; deliverable: boolean }
interface Rx { id: number; status: string; label: string }

const METHODS = [
  { v: "upi", l: "UPI", icon: Smartphone },
  { v: "card", l: "Credit / debit card", icon: CreditCard },
  { v: "netbanking", l: "Net banking", icon: Landmark },
  { v: "cod", l: "Cash on delivery", icon: Banknote },
] as const;

export function CheckoutForm({ addresses, prescriptions, location, coupon, tip: initialTip = 0, donate: initialDonate = false }: { addresses: Addr[]; prescriptions: Rx[]; location: { lat: number; lng: number } | null; coupon: string | null; tip?: number; donate?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const { items, refresh } = useCart();
  const [addressId, setAddressId] = useState<number | null>(addresses.find((a) => a.deliverable)?.id ?? null);
  const [rxId, setRxId] = useState<number | null>(prescriptions.find((p) => p.status === "approved")?.id ?? prescriptions[0]?.id ?? null);
  const [method, setMethod] = useState<(typeof METHODS)[number]["v"]>("upi");
  const tip = initialTip; // chosen in the cart; not changed on this page
  const [donate, setDonate] = useState(initialDonate);
  const [q, setQ] = useState<Quote | null>(null);
  const [adding, setAdding] = useState(!addresses.some((a) => a.deliverable));
  const [busy, setBusy] = useState(false);
  const lines = Object.entries(items).map(([id, qty]) => ({ productId: Number(id), qty }));

  const loadQuote = () => {
    if (!lines.length || !addressId) return;
    void api<Quote>("/api/v1/checkout/quote", { body: { items: lines, couponCode: coupon, tip, donate, addressId } }).then(setQ).catch(() => setQ(null));
  };
  useEffect(() => {
    loadQuote();
  }, [JSON.stringify(lines), addressId, tip, donate]); // eslint-disable-line react-hooks/exhaustive-deps

  async function place() {
    if (!addressId) return toast("Select a delivery address", "err");
    if (q?.rxRequired && !rxId) return toast("Attach a prescription for prescription medicines", "err");
    setBusy(true);
    try {
      const r = await api<{ code: string; payUrl?: string }>("/api/v1/orders", { body: { addressId, paymentMethod: method, couponCode: coupon, prescriptionId: q?.rxRequired ? rxId : null, tip, donate: donate && !!q?.donationOffer, surgeFee: Number(q?.totals?.surgeFee ?? 0) } });
      await refresh();
      router.push(r.payUrl ?? `/account/orders/${r.code}?placed=1`);
    } catch (e) {
      toast((e as Error).message, "err");
      loadQuote(); // surge or an order stop may have started since the total was shown
      setBusy(false);
    }
  }

  if (!lines.length) return <div className="py-10 text-center"><p className="mb-3">Your cart is empty.</p><LinkButton href="/medicines">Browse medicines</LinkButton></div>;

  return (
    <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
      <div className="space-y-4">
        <h1 className="text-xl font-bold">Checkout</h1>
        <Card className="p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold">Delivery address</h2>
            <button onClick={() => setAdding(true)} className="flex items-center gap-1 text-sm font-semibold text-brand-600"><Plus className="size-4" /> Add new</button>
          </div>
          <div className="space-y-2">
            {addresses.map((a) => (
              <label key={a.id} className={cn("flex gap-3 rounded-xl border p-3 text-sm", !a.deliverable ? "cursor-not-allowed border-line bg-bg-2 opacity-70" : addressId === a.id ? "cursor-pointer border-brand-500 bg-brand-50" : "cursor-pointer border-line")}>
                <input type="radio" name="addr" disabled={!a.deliverable} checked={addressId === a.id} onChange={() => setAddressId(a.id)} className="mt-1 accent-[var(--brand-500)]" />
                <span>
                  <b>{a.label}</b> · {a.text}
                  {!a.deliverable && <span className="mt-0.5 block text-xs font-semibold text-danger">We don&apos;t deliver to this PIN code yet</span>}
                </span>
              </label>
            ))}
          </div>
        </Card>
        {q?.rxRequired && (
          <Card className="p-4">
            <h2 className="mb-1 flex items-center gap-2 font-bold"><FileText className="size-4" /> Prescription</h2>
            <p className="mb-2 text-xs text-ink-3">Prescription medicines are dispatched only after a pharmacist verifies your prescription.</p>
            <div className="space-y-2">
              {prescriptions.map((p) => (
                <label key={p.id} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm", rxId === p.id ? "border-brand-500 bg-brand-50" : "border-line")}>
                  <input type="radio" name="rx" checked={rxId === p.id} onChange={() => setRxId(p.id)} className="accent-[var(--brand-500)]" />
                  <span className="flex-1">{p.label}</span>
                  <span className="text-xs capitalize text-ink-3">{p.status.replace("_", " ")}</span>
                </label>
              ))}
            </div>
            <Link href="/prescriptions/upload?next=/checkout" className="mt-2 inline-block text-sm font-semibold text-brand-600">+ Upload a new prescription</Link>
          </Card>
        )}
        <Card className="p-4">
          <h2 className="mb-2 font-bold">Payment</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {METHODS.map((m) => {
              const disabled = m.v === "cod" && q !== null && !q.codAllowed;
              return (
                <label key={m.v} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm", method === m.v ? "border-brand-500 bg-brand-50" : "border-line", disabled && "opacity-50")}>
                  <input type="radio" name="pm" disabled={disabled} checked={method === m.v} onChange={() => setMethod(m.v)} className="accent-[var(--brand-500)]" />
                  <m.icon className="size-4" /> {m.l}
                </label>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-ink-3">Online payments run in sandbox mode during development. Card details are entered only on the payment provider&apos;s page and never stored by us.</p>
        </Card>
      </div>
      <div className="space-y-3 md:sticky md:top-32 md:self-start">
        {q?.paused && <PausedNotice title={q.paused.title} text={q.paused.text} />}
        {q?.donationOffer && <DonationCard offer={q.donationOffer} checked={donate} onChange={setDonate} />}
        <Card className="p-4">
          {q?.totals ? <Totals t={q.totals} /> : <p className="text-sm text-ink-3">{q?.reason ?? (addressId ? "Calculating…" : "Add an address to see delivery charges")}</p>}
        </Card>
        <button
          onClick={place}
          disabled={!q?.totals || !!q.paused || busy}
          className="flex w-full items-center justify-between rounded-xl bg-brand-600 px-5 py-3 text-white transition hover:bg-brand-700 disabled:opacity-50"
        >
          <span className="text-left">
            <span className="block text-xl font-bold leading-tight">{q?.totals ? inr(q.totals.total) : "—"}</span>
            <span className="block text-[11px] font-medium uppercase tracking-wide opacity-90">Total to pay</span>
          </span>
          <span className="flex items-center gap-1 text-base font-semibold">
            {q?.paused ? "Orders are closed" : busy ? "Placing order…" : method === "cod" ? "Place order" : "Pay now"} <ChevronRight className="size-5" />
          </span>
        </button>
      </div>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add delivery address">
        <AddressForm
          initial={location ?? undefined}
          onSaved={(id) => {
            setAdding(false);
            setAddressId(id);
            router.refresh();
          }}
        />
      </Sheet>
    </div>
  );
}
