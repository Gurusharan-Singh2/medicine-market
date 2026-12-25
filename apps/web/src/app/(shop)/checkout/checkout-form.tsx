"use client";
import { useCart } from "@/components/client/cart-context";
import { api } from "@/components/client/fetcher";
import { Bill } from "@/components/client/bill";
import { PayButton } from "@/components/client/pay-button";
import { Sheet } from "@/components/client/sheet";
import { useToast } from "@/components/client/toast";
import { AddressForm } from "@/components/shop/address-form";
import { Card, LinkButton } from "@/components/ui";
import { cn } from "@/lib/utils";
import { Banknote, BellOff, Check, ChevronUp, CreditCard, DoorOpen, FileText, Landmark, MapPin, PawPrint, Phone, Plus, Smartphone } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Quote } from "@medical/core";
import { DELIVERY_INSTRUCTIONS } from "@medical/validation";
import { DonationCard, PausedNotice } from "@/components/client/cart-panel";

interface Addr { id: number; label: string; text: string; lat: number; lng: number; deliverable: boolean }
interface Rx { id: number; status: string; label: string }

const METHODS = [
  { v: "upi", l: "UPI", icon: Smartphone },
  { v: "card", l: "Credit / debit card", icon: CreditCard },
  { v: "netbanking", l: "Net banking", icon: Landmark },
  { v: "cod", l: "Cash on delivery", icon: Banknote },
] as const;

/** In the order of DELIVERY_INSTRUCTIONS. */
const INSTRUCTION_ICONS = [Phone, BellOff, DoorOpen, PawPrint];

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
  const [instructions, setInstructions] = useState<(typeof DELIVERY_INSTRUCTIONS)[number][]>([]);
  const [note, setNote] = useState("");
  const addressCard = useRef<HTMLDivElement>(null);
  const paymentCard = useRef<HTMLDivElement>(null);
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
      const r = await api<{ code: string; payUrl?: string }>("/api/v1/orders", { body: { addressId, paymentMethod: method, couponCode: coupon, prescriptionId: q?.rxRequired ? rxId : null, tip, donate: donate && !!q?.donationOffer, instructions, note, surgeFee: Number(q?.totals?.surgeFee ?? 0) } });
      await refresh();
      router.push(r.payUrl ?? `/account/orders/${r.code}?placed=1`);
    } catch (e) {
      toast((e as Error).message, "err");
      loadQuote(); // surge or an order stop may have started since the total was shown
      setBusy(false);
    }
  }

  const address = addresses.find((a) => a.id === addressId);
  const methodName = method === "card" ? "Card" : METHODS.find((m) => m.v === method)!.l;
  const show = (card: React.RefObject<HTMLDivElement | null>) => card.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  const pay = { totals: q?.totals, onClick: place, disabled: !q?.totals || !!q.paused || busy, label: q?.paused ? "Orders are closed" : busy ? "Placing order…" : method === "cod" ? "Place order" : "Pay now" };

  if (!lines.length) return <div className="py-10 text-center"><p className="mb-3">Your cart is empty.</p><LinkButton href="/medicines">Browse medicines</LinkButton></div>;

  return (
    <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
      <div className="space-y-4">
        <h1 className="text-xl font-bold">Checkout</h1>
        <div ref={addressCard}><Card className="p-4">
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
        </Card></div>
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
          <h2 className="font-bold">Delivery instructions</h2>
          <p className="mb-3 text-xs text-ink-3">Your delivery partner sees these. You give them the delivery code when they hand over the order.</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {DELIVERY_INSTRUCTIONS.map((name, i) => {
              const on = instructions.includes(name);
              const Icon = INSTRUCTION_ICONS[i]!;
              return (
                <button key={name} type="button" aria-pressed={on} onClick={() => setInstructions(on ? instructions.filter((x) => x !== name) : [...instructions, name])} className={cn("flex min-h-[84px] flex-col justify-between rounded-xl border p-3 text-left text-[13px] font-semibold leading-tight transition-colors", on ? "border-brand-600 bg-brand-50 text-brand-700" : "border-line hover:border-brand-500")}>
                  <span className="flex items-center justify-between"><Icon className="size-5" aria-hidden /><span className={cn("grid size-[18px] place-items-center rounded border-2", on ? "border-brand-600 bg-brand-600 text-white" : "border-line")}>{on && <Check className="size-3" aria-hidden />}</span></span>
                  {name}
                </button>
              );
            })}
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="Anything else? For example: blue gate, 2nd floor" aria-label="Note for the delivery partner" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-base focus:border-brand-500 focus:outline-none md:text-sm" />
        </Card>
        <div ref={paymentCard}><Card className="p-4">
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
        </Card></div>
      </div>
      <div className="space-y-3 md:sticky md:top-32 md:self-start">
        {q?.paused && <PausedNotice title={q.paused.title} text={q.paused.text} />}
        {q?.donationOffer && <DonationCard offer={q.donationOffer} checked={donate} onChange={setDonate} />}
        {q?.totals ? <Bill t={q.totals} refillPct={q.refillPct} /> : <Card className="p-4"><p className="text-sm text-ink-3">{q?.reason ?? (addressId ? "Calculating…" : "Add an address to see delivery charges")}</p></Card>}
        <PayButton {...pay} className="max-md:hidden" />
      </div>

      {/* Phones: address, payment method and the button stay in view */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-40 rounded-t-2xl bg-white shadow-[0_-6px_24px_rgb(16_40_28/0.14)] md:hidden">
        <button type="button" onClick={() => show(addressCard)} className="flex w-full items-center gap-3 border-b border-line px-4 py-2.5 text-left">
          <MapPin className="size-5 shrink-0 text-brand-600" aria-hidden />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-sm font-bold">{address ? `Delivering to ${address.label}` : "Select a delivery address"}</span>
            {address && <span className="mt-0.5 block truncate text-xs text-ink-3">{address.text}</span>}
          </span>
          <span className="text-sm font-semibold text-brand-600">{address ? "Change" : "Select"}</span>
        </button>
        <div className="flex items-center gap-3 px-3 pt-2.5">
          <button type="button" onClick={() => show(paymentCard)} className="w-[92px] shrink-0 text-left leading-tight" aria-label={`Paying with ${methodName}. Change`}>
            <span className="flex items-center gap-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink-3">Pay using <ChevronUp className="size-3" aria-hidden /></span>
            <span className="mt-0.5 block text-[13px] font-bold">{methodName}</span>
          </button>
          <PayButton {...pay} className="min-w-0 flex-1" />
        </div>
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
