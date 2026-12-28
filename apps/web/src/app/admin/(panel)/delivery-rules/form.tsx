"use client";
import { useAdminSave } from "@/components/portal/use-admin-save";
import { Button, Card, Field, Input } from "@/components/ui";
import { cn, inr } from "@/lib/utils";
import type { AppSettings } from "@medical/core";
import { deliveryFee } from "@medical/core/src/fees";
import { Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";

type Rules = Pick<AppSettings, "checkout" | "service" | "assignment">;

/** Number box that may be empty while typing. */
function Num({ value, onChange, min = 0, max, step = 1, ...rest }: { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; "aria-label"?: string }) {
  const [text, setText] = useState(String(value));
  const shown = Number(text) === value ? text : String(value);
  return <Input type="number" inputMode="decimal" min={min} max={max} step={step} value={text === "" ? "" : shown} onChange={(e) => { setText(e.target.value); if (e.target.value !== "") onChange(Number(e.target.value)); }} onBlur={() => { if (text === "") setText(String(value)); }} {...rest} />;
}

/** Two or more answers to one question. */
function Choice<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string, string][] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
      {options.map(([v, title, text]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)} className={cn("rounded-xl border px-3.5 py-3 text-left transition-colors", value === v ? "border-brand-600 bg-brand-50" : "border-line hover:border-brand-500")}>
          <span className="block text-sm font-bold">{title}</span>
          <span className="mt-0.5 block text-xs text-ink-3">{text}</span>
        </button>
      ))}
    </div>
  );
}

function Check({ on, onChange, label, hint, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={cn("flex items-start gap-3 text-sm", disabled ? "opacity-60" : "cursor-pointer")}>
      <input type="checkbox" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 accent-[var(--brand-600)]" />
      <span><b className="block font-semibold">{label}</b>{hint && <span className="text-xs text-ink-3">{hint}</span>}</span>
    </label>
  );
}

function Section({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return <Card className="space-y-4 p-4 md:p-5"><div><h2 className="font-bold">{title}</h2><p className="mt-0.5 text-sm text-ink-3">{text}</p></div>{children}</Card>;
}

export function DeliveryRules({ initial, whatsappReady }: { initial: Rules; whatsappReady: boolean }) {
  const { save, busy } = useAdminSave();
  const [d, setD] = useState(initial);
  const [km, setKm] = useState(4);
  const [cart, setCart] = useState(200);
  const fee = d.checkout.deliveryFee;
  const slabs = fee.slabs ?? [];
  const a = d.assignment;
  const setFee = (p: Partial<typeof fee>) => setD({ ...d, checkout: { ...d.checkout, deliveryFee: { ...fee, ...p } } });
  const setCheckout = (p: Partial<Rules["checkout"]>) => setD({ ...d, checkout: { ...d.checkout, ...p } });
  const setService = (p: Partial<Rules["service"]>) => setD({ ...d, service: { ...d.service, ...p } });
  const setA = (p: Partial<typeof a>) => setD({ ...d, assignment: { ...a, ...p } });
  const dirty = JSON.stringify(d) !== JSON.stringify(initial);
  const charge = deliveryFee(fee, km, cart * 100) / 100;
  const small = d.checkout.smallCart;
  const smallFee = small.below > 0 && cart < small.below ? small.fee : 0;

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save({ action: "delivery.save", ...d }, "Delivery rules saved"); }}>
      <Section title="Delivery charge" text="What the customer pays. It depends on the road distance from the pharmacy to the address.">
        <Choice value={fee.mode ?? "per_km"} onChange={(mode) => setFee({ mode, ...(mode === "slabs" && !slabs.length ? { slabs: [{ upToKm: 3, fee: 25 }, { upToKm: 6, fee: 40 }, { upToKm: 12, fee: 60 }] } : {}) })} options={[["per_km", "Base + per km", "A fixed amount for the first kilometres, then a price for each km"], ["slabs", "By distance", "A fixed price for each distance, for example up to 3 km ₹25"]]} />
        {fee.mode === "slabs" ? (
          <div className="space-y-2">
            {slabs.map((s, i) => (
              <div key={i} className="flex items-end gap-2">
                <Field label={i ? "" : "Up to (km)"} className="flex-1"><Num value={s.upToKm} min={0.5} max={50} step={0.5} aria-label={`Distance ${i + 1}, up to km`} onChange={(upToKm) => setFee({ slabs: slabs.map((x, j) => (j === i ? { ...x, upToKm } : x)) })} /></Field>
                <Field label={i ? "" : "Charge (₹)"} className="flex-1"><Num value={s.fee} max={500} aria-label={`Charge ${i + 1}`} onChange={(f) => setFee({ slabs: slabs.map((x, j) => (j === i ? { ...x, fee: f } : x)) })} /></Field>
                <button type="button" disabled={slabs.length === 1} onClick={() => setFee({ slabs: slabs.filter((_, j) => j !== i) })} aria-label={`Remove distance ${i + 1}`} className="grid size-11 shrink-0 place-items-center rounded-[10px] border border-line text-danger disabled:opacity-40"><Trash2 className="size-4" /></button>
              </div>
            ))}
            {slabs.length < 8 && <button type="button" onClick={() => setFee({ slabs: [...slabs, { upToKm: (slabs.at(-1)?.upToKm ?? 0) + 3, fee: (slabs.at(-1)?.fee ?? 0) + 15 }] })} className="flex h-10 items-center gap-1 text-sm font-semibold text-brand-600"><Plus className="size-4" aria-hidden /> Add a distance</button>}
            <p className="text-xs text-ink-3">Farther than the last distance: the last charge.</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Base charge (₹)"><Num value={fee.base} max={500} onChange={(base) => setFee({ base })} /></Field>
            <Field label="Covers the first (km)"><Num value={fee.includedKm} max={50} step={0.5} onChange={(includedKm) => setFee({ includedKm })} /></Field>
            <Field label="Then per km (₹)" hint="0 = same price everywhere"><Num value={fee.perKm} max={100} step={0.5} onChange={(perKm) => setFee({ perKm })} /></Field>
            <Field label="Never more than (₹)"><Num value={fee.maxFee} max={1000} onChange={(maxFee) => setFee({ maxFee })} /></Field>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Free delivery from (₹)" hint="0 = never free"><Num value={fee.freeAbove} max={100000} onChange={(freeAbove) => setFee({ freeAbove })} /></Field>
          <div className="self-center"><Check on={!!fee.round} onChange={(round) => setFee({ round })} label="Whole rupees only" hint="₹58.48 becomes ₹58" /></div>
        </div>
        <div className="rounded-xl bg-bg-2 p-3.5">
          <h3 className="text-sm font-bold">Try it</h3>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_1.4fr]">
            <Field label="Road distance (km)"><Num value={km} max={50} step={0.5} onChange={setKm} /></Field>
            <Field label="Items total (₹)"><Num value={cart} max={100000} onChange={setCart} /></Field>
            <p className="self-end pb-2 text-sm max-sm:col-span-2" role="status">Delivery <b>{charge ? inr(charge) : "free"}</b>{smallFee > 0 && <>, small cart {inr(smallFee)}</>}, platform fee {inr(d.checkout.platformFee)}. Customer pays <b>{inr(cart + charge + smallFee + d.checkout.platformFee)}</b></p>
          </div>
        </div>
      </Section>

      <Section title="Other charges" text="Added to every bill, next to the delivery charge.">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Platform fee (₹)"><Num value={d.checkout.platformFee} max={500} onChange={(platformFee) => setCheckout({ platformFee })} /></Field>
          <Field label="Small cart: below (₹)" hint="0 = no small cart charge"><Num value={small.below} max={10000} onChange={(below) => setCheckout({ smallCart: { ...small, below } })} /></Field>
          <Field label="Small cart charge (₹)"><Num value={small.fee} max={500} onChange={(f) => setCheckout({ smallCart: { ...small, fee: f } })} /></Field>
        </div>
      </Section>

      <Section title="How far you deliver" text="Straight-line distance from a pharmacy to the customer.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Normal limit (km)" hint="A pharmacy or city can have a lower limit of its own"><Num value={d.service.maxRadiusKm} min={1} max={30} step={0.5} onChange={(maxRadiusKm) => setService({ maxRadiusKm })} /></Field>
          <Field label="Limit inside your PIN codes (km)" hint="For wide village PIN codes whose centre a pharmacy covers"><Num value={d.service.pinReachKm} min={1} max={40} step={0.5} onChange={(pinReachKm) => setService({ pinReachKm })} /></Field>
        </div>
      </Section>

      <Section title="Pharmacies" text="A new order goes to the best open pharmacy that has all items. If it does not accept, the next one is asked.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Time to accept (seconds)"><Num value={a.vendorAcceptSeconds} min={30} max={1800} step={10} onChange={(vendorAcceptSeconds) => setA({ vendorAcceptSeconds })} /></Field>
          <Field label="Ask at most (pharmacies)"><Num value={a.maxVendorAttempts} min={1} max={20} onChange={(maxVendorAttempts) => setA({ maxVendorAttempts })} /></Field>
        </div>
        <div><p className="mb-1.5 text-[13px] font-medium text-ink-2">When no pharmacy accepts</p><Choice value={a.noVendor} onChange={(noVendor) => setA({ noVendor })} options={[["cancel", "Cancel the order", "An online payment is added to your refunds to send"], ["admin", "Wait for an admin", "You get a message and choose a pharmacy yourself"]]} /></div>
      </Section>

      <Section title="Riders" text="Riders are asked as soon as the pharmacy has accepted.">
        <Choice value={a.partnerMode} onChange={(partnerMode) => setA({ partnerMode })} options={[["all", "Ask all nearby together", "The first to accept gets the order. The others see that it is taken"], ["one", "Ask one after the other", "The nearest rider first, then the next"]]} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Time to accept (seconds)"><Num value={a.deliveryOfferSeconds} min={15} max={600} step={5} onChange={(deliveryOfferSeconds) => setA({ deliveryOfferSeconds })} /></Field>
          <Field label="Distance to pharmacy (km)"><Num value={a.partnerSearchKm} min={1} max={50} step={0.5} onChange={(partnerSearchKm) => setA({ partnerSearchKm })} /></Field>
          {a.partnerMode === "all" && <Field label="Riders asked together"><Num value={a.partnersAtOnce} min={1} max={50} onChange={(partnersAtOnce) => setA({ partnersAtOnce })} /></Field>}
          <Field label="Ask the same rider" hint="Times, when there is no answer"><Num value={a.partnerRounds} min={1} max={20} onChange={(partnerRounds) => setA({ partnerRounds })} /></Field>
          <Field label="Available after last seen (minutes)" hint="A phone in the pocket sends no location"><Num value={a.partnerSeenMinutes} min={5} max={720} step={5} onChange={(partnerSeenMinutes) => setA({ partnerSeenMinutes })} /></Field>
        </div>
      </Section>

      <Section title="WhatsApp" text="Pharmacies and riders always get a notification in their app. WhatsApp reaches them when the app is closed.">
        <Check on={a.whatsapp} disabled={!whatsappReady && !a.whatsapp} onChange={(whatsapp) => setA({ whatsapp })} label="Also send new orders on WhatsApp" hint={whatsappReady ? "Goes to the mobile number of each pharmacy and rider. Make sure these are real numbers first." : "OpenWA is not connected on this server"} />
      </Section>

      <div className="sticky bottom-0 z-10 -mx-1 flex items-center gap-3 rounded-t-xl bg-bg-2/95 px-1 py-3 backdrop-blur max-md:bottom-[57px]">
        <Button loading={busy} disabled={!dirty}>Save rules</Button>
        {dirty && <><button type="button" onClick={() => setD(initial)} className="text-sm font-semibold text-ink-2">Undo</button><span className="text-sm font-medium text-warn max-sm:hidden">Not saved yet</span></>}
      </div>
    </form>
  );
}
