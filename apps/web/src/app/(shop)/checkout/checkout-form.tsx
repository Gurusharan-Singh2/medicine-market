"use client";
import { useCart } from "@/components/client/cart-context";
import { api } from "@/components/client/fetcher";
import { Bill } from "@/components/client/bill";
import { CartGifts } from "@/components/client/cart-gifts";
import { PayButton } from "@/components/client/pay-button";
import { useToast } from "@/components/client/toast";
import { AddressDialog, type EditableAddress } from "@/components/shop/address-form";
import { Card, LinkButton } from "@/components/ui";
import { ADDRESS_TODO, cn, inr, statusLabel, etaText } from "@/lib/utils";
import { ProductThumb } from "@/components/shop/product-card";
import { ArrowLeft, Banknote, BellOff, Check, ChevronDown, ChevronUp, CreditCard, DoorOpen, FileText, FileUp, Landmark, Lock, MapPin, PawPrint, Phone, Plus, Smartphone, Timer } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Quote } from "@medical/core";
import { DELIVERY_INSTRUCTIONS } from "@medical/validation";
import { DonationCard, PausedNotice } from "@/components/client/cart-panel";

interface Addr extends EditableAddress { name: string; text: string; deliverable: boolean }
interface Rx { id: number; status: string; approvedFor: number[]; label: string }

const METHODS = [
  { v: "upi", l: "UPI", icon: Smartphone },
  { v: "card", l: "Credit / debit card", icon: CreditCard },
  { v: "netbanking", l: "Net banking", icon: Landmark },
  { v: "cod", l: "Cash on delivery", icon: Banknote },
] as const;

const RX_STATUS: Record<string, string> = { pending: "Not checked yet", approved: "Approved", needs_clarity: "Not readable, upload again" };

/** In the order of DELIVERY_INSTRUCTIONS. */
const INSTRUCTION_ICONS = [Phone, BellOff, DoorOpen, PawPrint];

export function CheckoutForm({ addresses, selectedId, prescriptions, location, coupon, sandbox, doctorCalls, tip: initialTip = 0, later = [], donate: initialDonate = false }: { addresses: Addr[]; selectedId: number | null; prescriptions: Rx[]; location: { lat: number; lng: number } | null; coupon: string | null; sandbox: boolean; doctorCalls: boolean; later?: number[]; tip?: number; donate?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const { items, refresh } = useCart();
  // The selected address, else the default one. When something is missing there, the customer completes it first:
  // silently taking another address would send the order to the wrong place.
  const preferred = addresses.find((a) => a.id === selectedId && a.deliverable) ?? addresses.find((a) => a.deliverable && !a.todo) ?? addresses.find((a) => a.deliverable) ?? null;
  const [addressId, setAddressId] = useState<number | null>(preferred && !preferred.todo ? preferred.id : null);
  const [rxId, setRxId] = useState<number | null>(prescriptions.find((p) => p.status === "approved")?.id ?? prescriptions[0]?.id ?? null);
  // Without a prescription a doctor can call. Chosen for customers who have none; `callPhone` null means the address number.
  const [byDoctor, setByDoctor] = useState(doctorCalls && !prescriptions.length);
  const [callPhone, setCallPhone] = useState<string | null>(null);
  const [q, setQ] = useState<Quote | null>(null);
  const [chosen, setMethod] = useState<(typeof METHODS)[number]["v"]>("upi");
  // Cash on delivery can stop being possible after it was chosen, for example when a surge charge is added.
  const method = chosen === "cod" && q && !q.codAllowed ? "upi" : chosen;
  const tip = initialTip; // chosen in the cart; not changed on this page
  const [donate, setDonate] = useState(initialDonate);
  const [choosing, setChoosing] = useState(false);
  const [showItems, setShowItems] = useState(false);
  const [rxMissing, setRxMissing] = useState(false);
  const [adding, setAdding] = useState(!addresses.some((a) => a.deliverable));
  const [finishing, setFinishing] = useState<Addr | null>(preferred?.todo ? preferred : null);
  const [busy, setBusy] = useState(false);
  const [instructions, setInstructions] = useState<(typeof DELIVERY_INSTRUCTIONS)[number][]>([]);
  const [note, setNote] = useState("");
  const addressCard = useRef<HTMLDivElement>(null);
  const rxCard = useRef<HTMLDivElement>(null);
  const paymentCard = useRef<HTMLDivElement>(null);
  const lines = Object.entries(items).map(([id, qty]) => ({ productId: Number(id), qty }));

  const loadQuote = () => {
    if (!lines.length || !addressId) return;
    void api<Quote>("/api/v1/checkout/quote", { body: { items: lines, couponCode: coupon, tip, donate, addressId, laterGiftIds: later } }).then(setQ).catch(() => setQ(null));
  };
  useEffect(() => {
    loadQuote();
  }, [JSON.stringify(lines), addressId, tip, donate]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Also the delivery place of the shop, so that the cart shows the same address and delivery charge. */
  function deliverTo(id: number) {
    setAddressId(id);
    const a = addresses.find((x) => x.id === id);
    void api("/api/v1/location", { body: { addressId: id, lat: a?.lat ?? 0, lng: a?.lng ?? 0 } }).then(() => window.dispatchEvent(new Event("location-changed"))).catch(() => {}).finally(() => router.refresh());
  }

  const phone = (callPhone ?? addresses.find((a) => a.id === addressId)?.phone ?? "").replace(/\D/g, "").slice(-10);

  async function place() {
    if (!addressId) {
      const open = addresses.find((a) => a.deliverable && a.todo);
      return open ? setFinishing(open) : setAdding(true);
    }
    if (q?.rxRequired && (byDoctor ? !/^[6-9]\d{9}$/.test(phone) : !rxId)) {
      setRxMissing(true);
      return show(rxCard);
    }
    setBusy(true);
    try {
      const r = await api<{ code: string; payUrl?: string }>("/api/v1/orders", { body: { addressId, paymentMethod: method, couponCode: coupon, prescriptionId: q?.rxRequired && !byDoctor ? rxId : null, consultPhone: q?.rxRequired && byDoctor ? phone : null, tip, donate: donate && !!q?.donationOffer, instructions, note, surgeFee: Number(q?.totals?.surgeFee ?? 0), giftIds: q?.totals?.giftIds ?? [] } });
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

  const count = lines.reduce((n, l) => n + l.qty, 0);
  // An approved prescription is good for the same medicines again. For others a pharmacist looks at it once more.
  const rxItems = (q?.lines ?? []).filter((l) => l.rxRequired).map((l) => l.productId);
  const covers = (p?: Rx) => !!p && rxItems.every((id) => p.approvedFor.includes(id));
  const checking = !!q?.rxRequired && (byDoctor || !covers(prescriptions.find((p) => p.id === rxId)));
  const list = choosing || !address ? addresses : [address];

  return (
    <div className="mx-auto max-w-5xl">
      <div className="sticky top-0 z-30 -mx-4 mb-3 flex items-center gap-2 bg-bg-2/95 px-2 pb-2 pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur md:static md:mx-0 md:mb-5 md:bg-transparent md:px-0 md:pt-4">
        <Link href="/cart" aria-label="Back to the cart" className="grid size-11 place-items-center rounded-full hover:bg-white"><ArrowLeft className="size-5" aria-hidden /></Link>
        <h1 className="flex-1 text-xl font-extrabold md:text-2xl">Checkout</h1>
        <span className="flex items-center gap-1.5 pr-2 text-[13px] font-semibold text-ink-2"><Lock className="size-4 text-brand-600" aria-hidden /> Secure payment</span>
      </div>
      <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
      <div className="space-y-4">
        <Card className="overflow-hidden rounded-2xl">
          <button type="button" aria-expanded={showItems} onClick={() => setShowItems(!showItems)} className="flex w-full items-center gap-3 p-4 text-left">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><Timer className="size-6" aria-hidden /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{q?.paused ? "Not delivering right now" : q?.vendorPreview ? checking ? byDoctor ? "Delivery soon after the doctor's call" : "Delivery soon after approval" : `Delivery in ${etaText(q.vendorPreview)} minutes` : "Your order"}</span>
              <span className="mt-0.5 block text-sm text-ink-3">{count} item{count > 1 ? "s" : ""}{checking && (byDoctor ? ", a doctor calls you first" : ", a pharmacist checks your prescription first")}</span>
            </span>
            {!showItems && <span className="flex shrink-0 max-[430px]:hidden">{(q?.lines ?? []).slice(0, 3).map((l, n) => <span key={l.productId} className={cn("w-11 overflow-hidden rounded-xl border border-line bg-white p-0.5", n > 0 && "-ml-4")}><ProductThumb name={l.name} form="Tablet" imageUrl={l.imageUrl} className="h-9" /></span>)}</span>}
            <ChevronDown className={cn("size-5 shrink-0 text-ink-3 transition-transform", showItems && "rotate-180")} aria-hidden />
          </button>
          {showItems && (
            <ul className="divide-y divide-line border-t border-line px-4">
              {(q?.lines ?? []).map((l) => (
                <li key={l.productId} className="flex items-center gap-3 py-3 text-sm">
                  <span className="w-12 shrink-0 rounded-xl border border-line p-0.5"><ProductThumb name={l.name} form="Tablet" imageUrl={l.imageUrl} className="h-10" /></span>
                  <span className="min-w-0 flex-1"><span className="line-clamp-2 font-medium leading-snug">{l.name}</span><span className="text-xs text-ink-3">{l.packSize} × {l.qty}</span></span>
                  {l.unitPrice && <b>{inr(Number(l.unitPrice) * l.qty)}</b>}
                </li>
              ))}
              <li className="py-3"><Link href="/cart" className="text-sm font-semibold text-brand-600">Change items</Link></li>
            </ul>
          )}
        </Card>

        <div ref={addressCard}><Card className="rounded-2xl p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold">{address && !choosing ? "Delivering to" : "Choose an address"}</h2>
            {address && !choosing && <button type="button" onClick={() => (addresses.length > 1 ? setChoosing(true) : setAdding(true))} className="-my-2 py-2 text-sm font-semibold text-brand-600">Change</button>}
          </div>
          <div className="space-y-2">
            {list.map((a) => (
              <label key={a.id} className={cn("flex items-start gap-3 rounded-xl text-sm", list.length > 1 || choosing ? "border p-3" : "", !a.deliverable ? "cursor-not-allowed border-line bg-bg-2 opacity-70" : "cursor-pointer", a.deliverable && (addressId === a.id ? "border-brand-500" : "border-line"), (list.length > 1 || choosing) && addressId === a.id && "bg-brand-50")}>
                {list.length > 1 || choosing ? <input type="radio" name="addr" disabled={!a.deliverable} checked={addressId === a.id} onChange={() => (a.todo ? setFinishing(a) : deliverTo(a.id))} onClick={() => !a.todo && setChoosing(false)} className="mt-1 accent-[var(--brand-500)]" /> : <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><MapPin className="size-5" aria-hidden /></span>}
                <span className="min-w-0">
                  <b className="block">{[a.label, a.name].filter(Boolean).join(", ")}</b><span className="text-ink-2">{a.text}</span>
                  {!a.deliverable && <span className="mt-0.5 block text-xs font-semibold text-danger">We don&apos;t deliver to this PIN code yet</span>}
                  {a.deliverable && a.todo && <button type="button" onClick={() => setFinishing(a)} className="mt-1.5 block rounded-full bg-warn-bg px-3 py-1.5 text-[13px] font-semibold text-warn">{ADDRESS_TODO[a.todo]}</button>}
                </span>
              </label>
            ))}
            {(choosing || !address) && <button type="button" onClick={() => setAdding(true)} className="flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-600"><Plus className="size-4" aria-hidden /> Add new address</button>}
          </div>
        </Card></div>
        {q?.rxRequired && (
          <div ref={rxCard} className="scroll-mt-20"><Card className={cn("rounded-2xl p-4", rxMissing && !byDoctor && !rxId && "border-danger ring-4 ring-danger/15")}>
            <h2 className="mb-1 flex items-center gap-2 font-bold"><FileText className="size-4" aria-hidden /> Prescription</h2>
            {rxMissing && !byDoctor && !rxId ? <p role="alert" className="mb-3 text-sm font-semibold text-danger">Add your prescription to place this order.</p> : <p className="mb-2 text-xs text-ink-3">{rxItems.length > 1 ? `Needed for ${rxItems.length} medicines.` : "Needed for 1 medicine."} {!byDoctor && "A pharmacist checks it before your medicines are sent."}</p>}
            {doctorCalls && (
              <div className={cn("mb-2 rounded-xl border text-sm", byDoctor ? "border-brand-500 bg-brand-50" : "border-line")}>
                <label className="flex cursor-pointer items-start gap-3 p-3">
                  <input type="radio" name="rx" checked={byDoctor} onChange={() => setByDoctor(true)} className="mt-1 accent-[var(--brand-500)]" />
                  <span><b className="block text-[15px]">Don&apos;t have a prescription?</b><span className="text-ink-2">A doctor calls you after the order. If the medicines are right for you, the doctor writes the prescription.</span></span>
                </label>
                {byDoctor && (
                  <div className="flex items-center gap-2 border-t border-brand-200 px-3 py-2">
                    <Phone className="size-4 shrink-0 text-brand-600" aria-hidden />
                    <label className="flex min-w-0 flex-1 items-center gap-2 text-ink-2"><span className="shrink-0">Doctor calls</span><input inputMode="numeric" autoComplete="tel-national" maxLength={10} aria-label="Number the doctor calls" value={phone} onChange={(e) => setCallPhone(e.target.value)} className="h-10 w-full min-w-0 rounded-lg border border-line bg-white px-3 text-base font-semibold text-ink focus:border-brand-500 focus:outline-none" /></label>
                  </div>
                )}
                {byDoctor && rxMissing && !/^[6-9]\d{9}$/.test(phone) && <p role="alert" className="px-3 pb-2 font-semibold text-danger">Enter a 10-digit mobile number.</p>}
              </div>
            )}
            <div className="space-y-2">
              {prescriptions.map((p) => (
                <label key={p.id} className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm", !byDoctor && rxId === p.id ? "border-brand-500 bg-brand-50" : "border-line")}>
                  <input type="radio" name="rx" checked={!byDoctor && rxId === p.id} onChange={() => { setRxId(p.id); setByDoctor(false); }} className="accent-[var(--brand-500)]" />
                  <span className="flex-1">{p.label}<span className="block text-xs text-ink-3">{p.status === "approved" && !covers(p) ? "Not yet checked for this medicine" : (RX_STATUS[p.status] ?? statusLabel(p.status))}</span></span>
                </label>
              ))}
            </div>
            <Link href="/prescriptions/upload?next=/checkout" className={cn("flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold", prescriptions.length ? "mt-1 w-fit text-brand-600" : "border-2 border-dashed border-brand-500 bg-brand-50 text-brand-700")}><FileUp className="size-4" aria-hidden /> {prescriptions.length ? "Upload another" : "Upload prescription"}</Link>
          </Card></div>
        )}
        <Card className="rounded-2xl p-4">
          <h2 className="font-bold">Delivery instructions</h2>
          <p className="mb-3 text-xs text-ink-3">Your delivery partner sees these. You give them the delivery code when they hand over the order.</p>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {DELIVERY_INSTRUCTIONS.map((name, i) => {
              const on = instructions.includes(name);
              const Icon = INSTRUCTION_ICONS[i]!;
              return (
                <button key={name} type="button" aria-pressed={on} onClick={() => setInstructions(on ? instructions.filter((x) => x !== name) : [...instructions, name])} className={cn("flex min-h-12 items-center gap-2 rounded-xl border p-3 text-left text-[13px] font-semibold leading-tight transition-colors", on ? "border-brand-600 bg-brand-50 text-brand-700" : "border-line hover:border-brand-500")}>
                  {on ? <Check className="size-5 shrink-0" aria-hidden /> : <Icon className="size-5 shrink-0" aria-hidden />}
                  {name}
                </button>
              );
            })}
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="Anything else? For example: blue gate, 2nd floor" aria-label="Note for the delivery partner" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-base focus:border-brand-500 focus:outline-none md:text-sm" />
        </Card>
        <div ref={paymentCard}><Card className="rounded-2xl p-4">
          <h2 className="mb-2 font-bold">Payment</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {METHODS.map((m) => {
              const disabled = m.v === "cod" && q !== null && !q.codAllowed;
              return (
                <label key={m.v} className={cn("flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm", method === m.v ? "border-brand-500 bg-brand-50" : "border-line", disabled && "cursor-not-allowed bg-bg-2 text-ink-3")}>
                  <input type="radio" name="pm" disabled={disabled} checked={method === m.v} onChange={() => setMethod(m.v)} className="accent-[var(--brand-500)]" />
                  <m.icon className="size-4 shrink-0" aria-hidden />
                  <span>{m.l}{disabled && q?.codReason && <span className="block text-xs">{q.codReason}</span>}</span>
                </label>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-ink-3">{sandbox && "Test mode: no real money moves. "}You enter card details only on the payment provider&apos;s page. We never store them.</p>
        </Card></div>
      </div>
      <div className="space-y-3 md:sticky md:top-32 md:self-start">
        {q?.paused && <PausedNotice title={q.paused.title} text={q.paused.text} />}
        {q?.donationOffer && <DonationCard offer={q.donationOffer} checked={donate} onChange={setDonate} />}
        <CartGifts gifts={(q?.gifts ?? []).filter((g) => g.state === "applied")} />
        {q?.totals ? <Bill t={q.totals} refillPct={q.refillPct} /> : <Card className="p-4"><p className="text-sm text-ink-3">{q?.reason ?? (addressId ? "Calculating…" : "Add an address to see delivery charges")}</p></Card>}
        <PayButton {...pay} className="max-md:hidden" />
      </div>

      {/* Phones: payment method and the button stay in view */}
      <div data-pay-bar className="pb-safe fixed inset-x-0 bottom-0 z-40 rounded-t-2xl bg-white shadow-[0_-6px_24px_rgb(16_40_28/0.14)] md:hidden">
        <div className="flex items-center gap-3 px-3 pt-2.5">
          <button type="button" onClick={() => show(paymentCard)} className="w-[92px] shrink-0 text-left leading-tight" aria-label={`Paying with ${methodName}. Change`}>
            <span className="flex items-center gap-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink-3">Pay using <ChevronUp className="size-3" aria-hidden /></span>
            <span className="mt-0.5 block text-[13px] font-bold">{methodName}</span>
          </button>
          <PayButton {...pay} className="min-w-0 flex-1" />
        </div>
      </div>
      </div>
      {(adding || finishing) && (
        <AddressDialog
          key={finishing?.id ?? "new"}
          address={finishing ?? undefined}
          initial={location ?? undefined}
          onClose={() => { setAdding(false); setFinishing(null); }}
          onSaved={(id) => {
            setAdding(false);
            setFinishing(null);
            setChoosing(false);
            deliverTo(id);
          }}
        />
      )}
    </div>
  );
}
