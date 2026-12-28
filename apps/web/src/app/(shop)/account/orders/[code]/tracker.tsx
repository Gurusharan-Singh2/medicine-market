"use client";
import { api } from "@/components/client/fetcher";
import { Map } from "@/components/client/map";
import { LottieArt } from "@/components/portal/lottie-art";
import { useRealtime } from "@/components/client/realtime";
import { SpinCard, type SpinData } from "@/components/client/spin-card";
import { useToast } from "@/components/client/toast";
import { ProductThumb } from "@/components/shop/product-card";
import { Badge, Button, Card, Skeleton, statusTone, Textarea } from "@/components/ui";
import { cn, fmtDate, inr, statusLabel } from "@/lib/utils";
import { dismissOrder, isFinished } from "@/components/client/live-orders";
import { ORDER_MESSAGES } from "@/lib/order-status";
import { ArrowLeft, Bike, Check, Copy, Download, KeyRound, LifeBuoy, MapPin, Package, Phone, Stethoscope, Store, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ReorderButton } from "../reorder-button";

interface Data {
  order: { id: number; code: string; status: string; total: string; itemsTotal: string; mrpTotal: string; discount: string; couponCode: string | null; deliveryFee: string; platformFee: string; smallCartFee?: string; tip: string; donation?: string; taxIncluded: string; paymentMethod: string; paymentStatus: string; deliveryOtp?: string; deliveryLat: string; deliveryLng: string; etaMins: number | null; cancelReason: string | null; rxRequired: boolean; createdAt: string; deliveredAt: string | null; addressSnapshot: Record<string, string> };
  vendor: { name: string; lat: number; lng: number; address: string } | null;
  partner: { name: string; phone: string | null; vehicle: string; rating: string; lat: number | null; lng: number | null } | null;
  history: { id: number; status: string; note: string | null; createdAt: string }[];
  path: { lat: number; lng: number }[];
  items: { id: number; productId: number; imageUrl: string | null; form: string; slug: string; name: string; packSize: string; qty: number; unitPrice: string; mrp: string; rxRequired: boolean; batchNo: string | null; expiry: string | null }[];
  etaMins: number | null;
  spin: SpinData | null;
  consult?: { status: "waiting" | "calling" | "done" | "ended"; phone: string; attempts: number; prescriptionId: number | null; doctor: { name: string; qualifications: string | null; registration: string | null } | null } | null;
  refunds?: { id: number; amount: string; status: string; processedAt: string | null }[];
}

const CALL: Record<"waiting" | "calling" | "missed", [string, string]> = {
  waiting: ["A doctor will call you", "Please keep your phone near. Tell the doctor your symptoms, illnesses, allergies and other medicines."],
  calling: ["The doctor is calling you", "Please answer the call. The doctor decides whether these medicines are right for you."],
  missed: ["The doctor could not reach you", "The doctor will try again soon. Please check your number and keep your phone near."],
};

/** Number the doctor calls, which the customer can still correct. */
function CallNumber({ code, phone, onSaved }: { code: string; phone: string; onSaved: () => void }) {
  const toast = useToast();
  const [edit, setEdit] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (edit === null) return <div className="mt-2 flex flex-wrap items-center gap-x-3 text-sm"><span>Number: <b>{phone.slice(-10)}</b></span><button type="button" onClick={() => setEdit(phone.slice(-10))} className="min-h-10 font-semibold text-brand-600">Change number</button></div>;
  return (
    <form className="mt-2 flex gap-2" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      try { await api(`/api/v1/orders/${code}/consult-phone`, { method: "PUT", body: { phone: edit } }); setEdit(null); onSaved(); toast("The doctor calls the new number"); }
      catch (err) { toast((err as Error).message, "err"); }
      finally { setBusy(false); }
    }}>
      <input required inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} aria-label="Mobile number for the call" value={edit} onChange={(e) => setEdit(e.target.value.replace(/\D/g, ""))} className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-base" />
      <Button loading={busy}>Save</Button>
    </form>
  );
}

const STEPS = [
  { label: "Order confirmed", match: ["awaiting_vendor", "vendor_accepted", "preparing"], first: ["awaiting_vendor", "rx_review", "pending_payment"] },
  { label: "Packed", match: ["ready_for_pickup", "searching_partner", "partner_assigned", "going_to_pickup", "arrived_at_pharmacy"], first: ["ready_for_pickup"] },
  { label: "Out for delivery", match: ["picked_up", "out_for_delivery", "arrived_at_customer"], first: ["picked_up", "out_for_delivery"] },
  { label: "Delivered", match: ["delivered"], first: ["delivered"] },
];

function CopyCode({ code }: { code: string }) {
  const toast = useToast();
  return <button onClick={() => { void navigator.clipboard?.writeText(code); toast("Order ID copied"); }} className="text-ink-3 hover:text-ink" aria-label="Copy order ID"><Copy className="size-4" /></button>;
}

function Help({ orderId, code }: { orderId: number; code: string }) {
  const toast = useToast();
  const [open, setOpen] = useState(typeof window !== "undefined" && location.hash === "#help");
  const [topic, setTopic] = useState("Item missing or damaged");
  const [msg, setMsg] = useState("");
  const [sent, setSent] = useState(false);
  if (sent) return <p className="text-sm text-brand-700">Thanks — our support team will contact you shortly.</p>;
  return (
    <div id="help">
      {!open ? (
        <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 text-sm font-semibold text-ink-2 hover:text-ink"><LifeBuoy className="size-4" /> Report a problem</button>
      ) : (
        <form className="space-y-2" onSubmit={async (e) => {
          e.preventDefault();
          try { await api("/api/v1/support", { body: { category: "order", orderId, subject: `${topic} — #${code}`, message: msg || topic } }); setSent(true); } catch (x) { toast((x as Error).message, "err"); }
        }}>
          <div className="flex flex-wrap gap-2">
            {["Item missing or damaged", "Wrong item", "Late delivery", "Payment / refund", "Prescription issue", "Other"].map((t) => (
              <button type="button" key={t} onClick={() => setTopic(t)} className={cn("rounded-full border px-3 py-1 text-xs", topic === t ? "border-brand-600 bg-brand-50 font-semibold text-brand-700" : "border-line")}>{t}</button>
            ))}
          </div>
          <Textarea value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Tell us what happened (optional)" maxLength={2000} />
          <div className="flex gap-2"><Button size="sm">Submit</Button><Button size="sm" variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button></div>
        </form>
      )}
    </div>
  );
}

export function OrderTracker({ code, justPlaced }: { code: string; justPlaced?: boolean }) {
  const toast = useToast();
  const [d, setD] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("Ordered by mistake");
  const load = useCallback(() => api<Data>(`/api/v1/orders/${code}`).then(setD).catch(() => {}), [code]);
  useEffect(() => void load(), [load]);
  const done = !!d && isFinished(d.order.status);
  useRealtime(
    {
      order_updated: () => void load(),
      partner_location: (x) => setD((cur) => (cur && cur.partner ? { ...cur, partner: { ...cur.partner, lat: Number(x.lat), lng: Number(x.lng) }, path: [...cur.path, { lat: Number(x.lat), lng: Number(x.lng) }] } : cur)),
    },
    { order: code, onPoll: () => { if (!done && !document.hidden) void load(); }, pollMs: 10000 },
  );
  // A phone stops timers in the background, so read the status again as soon as the page is looked at.
  useEffect(() => {
    const seen = () => { if (!document.hidden) void load(); };
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [load]);
  const status = d?.order.status;
  useEffect(() => { if (done && status) dismissOrder(code, status); }, [done, status, code]); // seen here, so the live bar needn't tell it
  if (!d) return <Skeleton className="h-96" />;
  const o = d.order;
  const waiting = ["rx_review", "pending_payment"].includes(o.status); // nobody is packing yet, so there is no arrival time
  const placed = justPlaced && !["pending_payment", "cancelled", "delivery_failed", "returned_to_vendor", "delivered"].includes(o.status);
  const cancelled = ["cancelled", "returned_to_vendor", "delivery_failed"].includes(o.status);
  const stepIdx = STEPS.findIndex((s) => s.match.includes(o.status));
  const stepTime = (i: number) => d.history.find((h) => STEPS[i]!.first.includes(h.status))?.createdAt;
  const live = ["partner_assigned", "going_to_pickup", "arrived_at_pharmacy", "picked_up", "out_for_delivery", "arrived_at_customer"].includes(o.status);
  const call = o.status === "rx_review" && d.consult && d.consult.status !== "done" ? d.consult : null;
  const [title, sub] = call ? CALL[call.status === "calling" ? "calling" : call.attempts ? "missed" : "waiting"] : (ORDER_MESSAGES[o.status] ?? [statusLabel(o.status), ""]);
  const addr = o.addressSnapshot ?? {};
  const qty = d.items.reduce((s, i) => s + i.qty, 0);
  const points = [{ lat: Number(o.deliveryLat), lng: Number(o.deliveryLng), kind: "home" as const, label: "You" }, ...(d.vendor ? [{ lat: d.vendor.lat, lng: d.vendor.lng, kind: "store" as const, label: d.vendor.name }] : []), ...(d.partner?.lat && d.partner.lng ? [{ lat: d.partner.lat, lng: d.partner.lng, kind: "rider" as const, label: d.partner.name }] : [])];
  const row = (l: string, v: string, cls = "") => <div className={cn("flex justify-between py-1.5", cls)}><span>{l}</span><span>{v}</span></div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Link href="/account/orders" className="hidden size-10 place-items-center rounded-xl border border-line bg-white md:grid" aria-label="Back to orders"><ArrowLeft className="size-5" /></Link>
        <h1 className="text-xl font-bold md:text-2xl">Order details</h1>
      </div>

      {d.spin && <SpinCard code={o.code} data={d.spin} justPlaced={!!placed} onDone={() => void load()} />}

      {placed && !d.spin && (
        <div className="relative isolate overflow-hidden rounded-3xl bg-[linear-gradient(180deg,#0f6b3c,#1f9d5c)] px-5 py-6 text-white md:px-8" role="status">
          <div className="order-pop mb-3 grid size-12 place-items-center rounded-full bg-white text-brand-600"><Check className="size-7 stroke-[3]" aria-hidden /></div>
          <h2 className="text-2xl font-extrabold tracking-tight md:text-3xl">Order placed</h2>
          <p className="mt-1 max-w-[52%] text-[15px] text-white/90 md:max-w-md">{call ? "A doctor will call you soon." : o.status === "rx_review" ? "A pharmacist is checking your prescription." : d.etaMins ? `It reaches you in about ${d.etaMins} minutes.` : "We tell you when it is on the way."}</p>
          <LottieArt src="/animations/delivery-scooter.json" poster="/health/partners/delivery.svg#svgView(viewBox(-46,-2,312,178))" className="absolute -right-4 bottom-0 -z-10 h-28 w-44 sm:h-32 sm:w-56 md:right-8 md:h-40 md:w-72" />
        </div>
      )}

      <Card className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4 md:p-5">
        <span className="hidden size-12 place-items-center rounded-xl bg-bg-2 sm:grid"><Package className="size-6 text-ink-2" /></span>
        <div><div className="text-xs text-ink-3">Order ID</div><div className="flex items-center gap-1.5 font-bold">#{o.code} <CopyCode code={o.code} /></div></div>
        <div className="sm:border-l sm:border-line sm:pl-6"><div className="text-xs text-ink-3">Placed</div><div className="font-semibold">{fmtDate(o.createdAt)}</div></div>
        <div className="sm:border-l sm:border-line sm:pl-6"><div className="text-xs text-ink-3">Items</div><div className="font-semibold">{qty}</div></div>
        <div className="sm:border-l sm:border-line sm:pl-6"><div className="text-xs text-ink-3">Total</div><div className="font-bold">{inr(o.total)}</div></div>
        <div className="ml-auto"><ReorderButton code={o.code} label="Buy again" /></div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <Card className="p-4 md:p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">Track order</h2>
              <Badge tone={statusTone(o.status)}>{statusLabel(o.status)}</Badge>
            </div>
            {cancelled ? (
              <div className="flex gap-3 rounded-xl bg-danger-bg p-4 text-sm text-danger"><X className="size-5 shrink-0" /><div><b>{title}</b><div>{o.cancelReason ?? sub}</div></div></div>
            ) : (
              <>
                <ol className="relative mb-5 grid grid-cols-4">
                  {STEPS.map((s, i) => {
                    const done = i <= stepIdx;
                    const t = stepTime(i);
                    return (
                      <li key={s.label} className="relative flex flex-col items-center text-center">
                        {i > 0 && <span className={cn("absolute right-1/2 top-4 h-0.5 w-full", i <= stepIdx ? "bg-brand-600" : "bg-line")} aria-hidden />}
                        <span className={cn("relative z-10 grid size-8 place-items-center rounded-full border-2", done ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-ink-3")}>{done ? <Check className="size-4 stroke-[3]" /> : <span className="size-2 rounded-full bg-line" />}</span>
                        <span className={cn("mt-2 text-[11px] font-semibold sm:text-sm", done ? "text-ink" : "text-ink-3")}>{s.label}</span>
                        {t && done && <span className="text-[10px] text-ink-3 sm:text-xs">{new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }).format(new Date(t))}</span>}
                      </li>
                    );
                  })}
                </ol>
                <div className="flex items-start gap-3 rounded-xl bg-bg-2 p-4">
                  <Package className="mt-0.5 size-5 shrink-0 text-ink-2" />
                  <div className="flex-1 text-sm"><b className="text-base">{title}</b><div className="text-ink-2">{sub}</div>{call && <CallNumber code={o.code} phone={call.phone} onSaved={() => void load()} />}{o.status === "rx_review" && d.etaMins ? <div className="mt-1 text-ink-2">After {call ? "the call" : "approval"} it takes about {d.etaMins} minutes.</div> : null}</div>
                  {!waiting && o.status !== "delivered" && d.etaMins ? <div className="shrink-0 text-right"><div className="text-xs text-ink-3">Arriving in</div><div className="text-lg font-extrabold">~{d.etaMins} min</div></div> : null}
                </div>
                {o.deliveryOtp && ["picked_up", "out_for_delivery", "arrived_at_customer"].includes(o.status) && (
                  <div className="mt-3 flex items-center gap-3 rounded-xl border border-brand-200 bg-brand-50 p-3">
                    <KeyRound className="size-5 text-brand-600" />
                    <div className="text-sm">Delivery OTP — share only at your door: <b className="text-lg tracking-[0.3em]">{o.deliveryOtp}</b></div>
                  </div>
                )}
                {d.consult?.doctor && (
                  <div className="mt-3 flex items-center gap-3 rounded-xl border border-line p-3 text-sm">
                    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600"><Stethoscope className="size-5" aria-hidden /></span>
                    <div className="min-w-0 flex-1"><b className="block text-base">{d.consult.doctor.name}</b><span className="text-ink-3">{d.consult.doctor.qualifications}, Reg. no. {d.consult.doctor.registration}</span></div>
                    {d.consult.prescriptionId && <a href={`/api/v1/files/prescription/${d.consult.prescriptionId}`} target="_blank" className="flex min-h-11 shrink-0 items-center font-semibold text-brand-600">Prescription</a>}
                  </div>
                )}
                {live && d.partner && (
                  <div className="mt-3 flex items-center gap-3 rounded-xl border border-line p-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600"><Bike className="size-5" aria-hidden /></span>
                    <div className="min-w-0 flex-1 text-sm"><b className="block truncate text-base">{d.partner.name}</b><span className="text-ink-3">Your delivery partner · ★ {d.partner.rating}</span></div>
                    {d.partner.phone && <a href={`tel:${d.partner.phone}`} aria-label={`Call ${d.partner.name}`} className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-brand-600 px-4 text-sm font-bold text-white"><Phone className="size-4" aria-hidden /> Call</a>}
                  </div>
                )}
                {live && <Map className="mt-3 h-64" points={points} path={d.path} />}
              </>
            )}
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer font-semibold text-ink-2">Full timeline</summary>
              <ol className="mt-2 space-y-2 border-l-2 border-line pl-4">
                {d.history.map((h) => <li key={h.id}><span className="font-medium">{h.note ?? statusLabel(h.status)}</span><span className="block text-xs text-ink-3">{fmtDate(h.createdAt)}</span></li>)}
              </ol>
            </details>
          </Card>

          <Card className="p-4 md:p-5">
            <h2 className="mb-3 text-lg font-bold">Items in this order ({qty})</h2>
            <div className="hidden grid-cols-[1fr_44px_72px_80px] gap-2 rounded-lg bg-bg-2 px-3 py-2 text-xs font-semibold uppercase text-ink-3 sm:grid"><span>Item</span><span className="text-center">Qty</span><span className="text-right">Price</span><span className="text-right">Total</span></div>
            <ul className="divide-y divide-line">
              {d.items.map((i) => (
                <li key={i.id} className="grid grid-cols-[1fr_auto] items-center gap-2 px-1 py-3 sm:grid-cols-[1fr_44px_72px_80px] sm:px-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 shrink-0"><ProductThumb name={i.name} form={i.form} imageUrl={i.imageUrl} className="h-12" /></div>
                    <div className="min-w-0 text-sm">
                      <div className="font-semibold"><Link href={`/medicine/${i.slug}`} className="hover:underline">{i.name}</Link> {i.rxRequired && <Badge tone="amber">Rx</Badge>}</div>
                      <div className="text-xs text-ink-3">{i.packSize}{i.batchNo ? ` · Batch ${i.batchNo} · Exp ${i.expiry}` : ""}<span className="sm:hidden"> · {i.qty} × {inr(i.unitPrice)}</span></div>
                    </div>
                  </div>
                  <span className="hidden text-center text-sm sm:block">{i.qty}</span>
                  <span className="hidden text-right text-sm sm:block">{inr(i.unitPrice)}</span>
                  <span className="text-right text-sm font-semibold">{inr(Number(i.unitPrice) * i.qty)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="space-y-4 p-4 md:p-5">
            <h2 className="text-lg font-bold">Delivery details</h2>
            <div className="flex gap-3 text-sm"><MapPin className="mt-0.5 size-5 shrink-0 text-ink-3" /><div><b>{addr.label ?? "Delivery address"}</b><div className="text-ink-2">{addr.recipientName} · {addr.phone}</div><div className="text-ink-3">{[addr.line1, addr.line2, addr.landmark, addr.city, addr.pincode].filter(Boolean).join(", ")}</div>{addr.instructions && <div className="mt-1 text-ink-2">Note for delivery: {addr.instructions}</div>}</div></div>
            {d.vendor && <div className="flex gap-3 text-sm"><Store className="mt-0.5 size-5 shrink-0 text-teal-600" /><div><b>Dispensed by {d.vendor.name}</b><div className="text-ink-3">{d.vendor.address}</div></div></div>}
            {d.partner && <div className="flex gap-3 text-sm"><Bike className="mt-0.5 size-5 shrink-0 text-info" /><div><b>{d.partner.name}</b> · ★ {d.partner.rating}<div className="text-ink-3"><span className="capitalize">{d.partner.vehicle}</span>{d.partner.phone && <span> · {d.partner.phone}</span>}</div></div></div>}
          </Card>

          <Card className="p-4 md:p-5">
            <h2 className="mb-2 text-lg font-bold">Bill details</h2>
            <div className="text-sm text-ink-2">
              {row("MRP total", inr(o.mrpTotal))}
              {Number(o.mrpTotal) > Number(o.itemsTotal) && row("Product discount", `− ${inr(Number(o.mrpTotal) - Number(o.itemsTotal))}`, "text-brand-600")}
              {Number(o.discount) > 0 && row(o.couponCode?.startsWith("SPIN") ? "Spin gift" : o.couponCode ? `Coupon (${o.couponCode})` : "Refill discount", `− ${inr(o.discount)}`, "text-brand-600")}
              {row("Delivery fee", Number(o.deliveryFee) ? inr(o.deliveryFee) : "FREE")}
              {row("Platform fee", inr(o.platformFee))}
              {Number(o.smallCartFee ?? 0) > 0 && row("Small cart charge", inr(o.smallCartFee!))}
              {Number(o.tip) > 0 && row("Delivery partner tip", inr(o.tip))}
              {Number(o.donation ?? 0) > 0 && row("Donation", inr(o.donation!))}
              <div className="mt-1 flex justify-between border-t border-line pt-2 text-base font-bold text-ink"><span>Total paid</span><span>{inr(o.total)}</span></div>
              <p className="mt-1 text-xs text-ink-3">Includes GST of {inr(o.taxIncluded)}</p>
            </div>
            <div className="mt-4 space-y-1 border-t border-line pt-3 text-sm">
              <div className="text-xs text-ink-3">Payment</div>
              <div className="font-semibold">{o.paymentMethod === "cod" ? "Cash on delivery" : `Paid via ${o.paymentMethod.toUpperCase()}`} · <span className="font-normal text-ink-3">{statusLabel(o.paymentStatus)}</span></div>
              {d.refunds?.filter((r) => r.status !== "failed").map((r) => (
                <div key={r.id} className={cn("mt-2 rounded-xl px-3 py-2 text-[13px]", r.status === "processed" ? "bg-brand-50 text-brand-700" : "bg-warn-bg text-warn")}>
                  <b>{r.status === "processed" ? "Refund sent" : "Refund pending"} · {inr(r.amount)}</b>
                  <div>{r.status === "processed" ? `Sent on ${fmtDate(r.processedAt!)}.` : "We will send it back and tell you when it is done."}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-col gap-3">
              {o.status === "delivered" && <a href={`/api/v1/orders/${o.code}/invoice`} target="_blank" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-600"><Download className="size-4" /> Download invoice</a>}
              {["pending_payment", "rx_review", "awaiting_vendor", "vendor_accepted", "preparing"].includes(o.status) &&
                (cancelling ? (
                  <div className="space-y-2">
                    <select value={reason} onChange={(e) => setReason(e.target.value)} className="h-10 w-full rounded-[10px] border border-line px-2 text-sm">
                      {["Ordered by mistake", "Delivery is taking too long", "Want to change items", "Found a better price", "Other"].map((r) => <option key={r}>{r}</option>)}
                    </select>
                    <div className="flex gap-2">
                      <Button size="sm" variant="danger" loading={busy} onClick={async () => { setBusy(true); try { await api(`/api/v1/orders/${o.code}/cancel`, { body: { reason } }); toast("Order cancelled"); setCancelling(false); await load(); } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); } }}>Confirm cancellation</Button>
                      <Button size="sm" variant="ghost" onClick={() => setCancelling(false)}>Keep order</Button>
                    </div>
                  </div>
                ) : (
                  <button onClick={() => setCancelling(true)} className="w-fit text-sm font-semibold text-danger">Cancel order</button>
                ))}
              <Help orderId={o.id} code={o.code} />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
