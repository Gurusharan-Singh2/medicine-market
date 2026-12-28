"use client";
import { api } from "@/components/client/fetcher";
import { beep, useRealtime } from "@/components/client/realtime";
import { useToast } from "@/components/client/toast";
import { Countdown } from "@/components/portal/countdown";
import { PushBanner } from "@/components/portal/push-banner";
import { Badge, Button, Card, Skeleton, Stat, statusTone } from "@/components/ui";
import { cn, fmtDate, inr, statusLabel } from "@/lib/utils";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

interface Item { name: string; qty: number; rx: boolean }
interface D {
  vendor: { name: string; kycStatus: string; acceptingOrders: boolean };
  stats: Record<string, number | string>;
  offers: { id: number; orderId: number; code: string; expiresAt: string; total: string; rxRequired: boolean; prescriptionId: number | null; items: Item[] }[];
  active: { id: number; code: string; status: string; total: string; pickupOtp: string; createdAt: string; rxRequired: boolean; prescriptionId: number | null; rxStatus: string | null; ready: number; items: Item[] }[];
  recent: { id: number; code: string; status: string; total: string; createdAt: string }[];
  lowStock: { name: string; stock: number; reserved: number }[];
  expiring: { name: string; batchNo: string; expiry: string; qty: number }[];
}

const REJECT_REASONS = ["Item out of stock", "Store closing", "Cannot verify prescription", "Too busy right now"];

/** What the pharmacy wants to know about the rider while an order waits. */
const RIDER: Record<string, string> = { ready_for_pickup: "Looking for a delivery partner", searching_partner: "Looking for a delivery partner", partner_assigned: "Delivery partner found", going_to_pickup: "Delivery partner is on the way", arrived_at_pharmacy: "Delivery partner is here" };
type Tab = "new" | "preparing" | "ready";

function Items({ items }: { items: Item[] }) {
  return <ul className="my-2 space-y-0.5 text-[15px] text-ink-2">{items.map((i, k) => <li key={k}><b className="text-ink">{i.qty} ×</b> {i.name} {i.rx && <Badge tone="amber">Rx</Badge>}</li>)}</ul>;
}

function Column({ title, count, shown, hot, empty, children }: { title: string; count: number; shown: boolean; hot?: boolean; empty: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={cn("rounded-2xl p-3 lg:block", hot && count ? "bg-[#fff1d9]" : "bg-[#e6edeb]", !shown && "hidden")}>
      <h2 className="flex justify-between px-1 pb-2.5 font-bold max-lg:hidden"><span>{title}</span><span>{count}</span></h2>
      {count ? <div className="space-y-3">{children}</div> : <p className="px-1 py-6 text-center text-sm text-ink-3">{empty}</p>}
    </section>
  );
}

export function VendorDashboard({ pushKey }: { pushKey: string | null }) {
  const toast = useToast();
  const [d, setD] = useState<D | null>(null);
  const [tab, setTab] = useState<Tab>("new");
  const [rejecting, setRejecting] = useState<number | null>(null);
  const seen = useRef<Set<number>>(new Set());
  const load = useCallback(async () => {
    try {
      const r = await api<D>("/api/v1/vendor/dashboard");
      const fresh = r.offers.filter((o) => !seen.current.has(o.id));
      if (fresh.length && seen.current.size) {
        beep();
        toast(`New order ${fresh[0]!.code}`);
      }
      r.offers.forEach((o) => seen.current.add(o.id));
      if (!seen.current.size) seen.current.add(-1);
      setD(r);
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }, [toast]);
  useEffect(() => void load(), [load]);
  useRealtime({ vendor_offer: () => void load(), order_updated: () => void load() }, { onPoll: () => void load(), pollMs: 10000 });

  const act = async (url: string, body: unknown, msg: string) => {
    try {
      await api(url, { body });
      toast(msg);
      setRejecting(null);
      await load();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  };

  if (!d) return <Skeleton className="h-96" />;
  const s = d.stats;
  const ready = d.active.filter((o) => Number(o.ready));
  const preparing = d.active.filter((o) => !Number(o.ready));
  const tabs: [Tab, string, number][] = [["new", "New", d.offers.length], ["preparing", "Preparing", preparing.length], ["ready", "Ready", ready.length]];
  const today = Number(s.today);

  const order = (o: D["active"][number]) => (
    <Card key={o.id} className="p-4">
      <div className="flex items-center justify-between gap-2"><b>#{o.code}</b><b>{inr(o.total)}</b></div>
      {RIDER[o.status] && <p className={cn("mt-1 text-sm font-semibold", o.status === "arrived_at_pharmacy" ? "text-warn" : "text-brand-700")}>{RIDER[o.status]}</p>}
      <Items items={o.items} />
      {o.prescriptionId && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <a className="font-semibold text-brand-700 underline underline-offset-2" href={`/api/v1/files/prescription/${o.prescriptionId}?portal=vendor`} target="_blank">Open prescription</a>
          <Badge tone={statusTone(o.rxStatus ?? "pending")}>{statusLabel(o.rxStatus ?? "pending")}</Badge>
        </div>
      )}
      {o.status === "rx_review" && o.prescriptionId ? (
        <div className="space-y-2">
          <p className="text-sm text-ink-3">Your registered pharmacist must check the prescription first.</p>
          <Button className="w-full" onClick={() => act(`/api/v1/vendor/prescriptions/${o.prescriptionId}`, { action: "approved" }, "Prescription approved")}>Approve prescription</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" variant="outline" onClick={() => act(`/api/v1/vendor/prescriptions/${o.prescriptionId}`, { action: "needs_clarity", reason: "Please upload a clearer photo of the prescription" }, "Asked for a clearer prescription")}>Ask for a clear photo</Button>
            <Button size="sm" variant="outline" onClick={() => act(`/api/v1/vendor/prescriptions/${o.prescriptionId}`, { action: "rejected", reason: "Prescription is not valid for the medicines ordered" }, "Prescription rejected")}>Reject</Button>
          </div>
        </div>
      ) : Number(o.ready) ? (
        <div className="flex items-center justify-between rounded-xl bg-brand-50 px-3.5 py-2.5 text-sm text-brand-700">Pickup code for the rider <b className="text-xl tracking-[0.2em]">{o.pickupOtp}</b></div>
      ) : o.status !== "rx_review" ? (
        <div className="flex gap-2">
          {o.status === "vendor_accepted" && <Button variant="secondary" onClick={() => act(`/api/v1/vendor/orders/${o.id}/status`, { status: "preparing" }, "Marked as preparing")}>Start</Button>}
          <Button className="flex-1" onClick={() => act(`/api/v1/vendor/orders/${o.id}/status`, { status: "ready_for_pickup" }, "Ready for pickup")}>Mark as ready</Button>
        </div>
      ) : null}
    </Card>
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold">{d.vendor.name}</h1>
        <p className="mt-0.5 text-[15px] text-ink-3">{today} {today === 1 ? "order" : "orders"} today, {inr(s.pendingSettlement)} waiting to be paid to you</p>
      </div>
      {d.vendor.kycStatus !== "approved" ? <p className="rounded-xl bg-warn-bg px-4 py-3 font-semibold text-warn">{d.vendor.kycStatus === "pending" ? "We are checking your documents. You will get orders after that." : "Your store can't get orders now. Please contact support."}</p> : !d.vendor.acceptingOrders && <p className="rounded-xl bg-warn-bg px-4 py-3 font-semibold text-warn">Your store is paused and gets no new orders. Please contact support.</p>}

      {d.vendor.kycStatus === "approved" && <PushBanner publicKey={pushKey} />}

      <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#e6edeb] p-1 lg:hidden" role="tablist">
        {tabs.map(([v, label, n]) => <button key={v} role="tab" aria-selected={tab === v} onClick={() => setTab(v)} className={cn("h-10 rounded-lg text-sm font-semibold", tab === v ? "bg-white shadow-card" : "text-ink-2")}>{label} <span className={cn("ml-0.5", v === "new" && n > 0 && "rounded-full bg-warn px-1.5 text-white")}>{n}</span></button>)}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-3 2xl:grid-cols-[1fr_1fr_1fr_320px]">
        <Column title="New" count={d.offers.length} shown={tab === "new"} hot empty="No new orders. You will hear a sound.">
          {d.offers.map((o) => (
            <Card key={o.id} className="border-2 border-warn/60! p-4">
              <div className="flex items-center justify-between"><b>#{o.code}</b><span className="text-lg"><Countdown to={o.expiresAt} onEnd={() => void load()} /></span></div>
              <Items items={o.items} />
              <div className="text-2xl font-extrabold">{inr(o.total)}</div>
              {o.rxRequired && <p className="mt-1 text-sm font-semibold text-warn">Prescription checked by a pharmacist</p>}
              {rejecting === o.id ? (
                <div className="mt-3 space-y-2">
                  <p className="text-sm font-semibold">Why do you reject it?</p>
                  {REJECT_REASONS.map((r) => <Button key={r} className="w-full" variant="outline" onClick={() => act(`/api/v1/vendor/offers/${o.id}`, { accept: false, reason: r }, "Order rejected")}>{r}</Button>)}
                  <button onClick={() => setRejecting(null)} className="h-9 w-full text-sm font-semibold text-ink-2">Back</button>
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-[2fr_1fr] gap-2">
                  <Button size="lg" className="bg-[#168048]! hover:opacity-90" onClick={() => act(`/api/v1/vendor/offers/${o.id}`, { accept: true }, "Order accepted")}>Accept</Button>
                  <Button size="lg" variant="outline" onClick={() => setRejecting(o.id)}>Reject</Button>
                </div>
              )}
            </Card>
          ))}
        </Column>
        <Column title="Preparing" count={preparing.length} shown={tab === "preparing"} empty="Nothing to prepare">{preparing.map(order)}</Column>
        <Column title="Ready for pickup" count={ready.length} shown={tab === "ready"} empty="Nothing waiting for pickup">{ready.map(order)}</Column>
        <div className="grid gap-4 md:grid-cols-2 lg:col-span-3 2xl:col-span-1 2xl:grid-cols-1">
          <Card className="p-4">
            <h2 className="mb-2 font-bold">Running low</h2>
            {d.lowStock.length ? <ul className="max-h-60 space-y-2 overflow-y-auto pr-1 text-sm">{d.lowStock.map((x, i) => <li key={i} className="flex justify-between gap-3"><span>{x.name}</span><b className="shrink-0 text-warn">{x.stock - x.reserved} left</b></li>)}</ul> : <p className="text-sm text-ink-3">Everything is in stock.</p>}
          </Card>
          <Card className="p-4">
            <h2 className="font-bold">Expires soon</h2>
            <p className="mb-2 text-xs text-ink-3">Within 45 days. Expired packs can&apos;t be sold.</p>
            {d.expiring.length ? <ul className="max-h-60 space-y-2 overflow-y-auto pr-1 text-sm">{d.expiring.map((x, i) => <li key={i} className="flex justify-between gap-3"><span>{x.name}<span className="block text-xs text-ink-3">Batch {x.batchNo}, {x.qty} left</span></span><b className={cn("shrink-0", new Date(x.expiry) < new Date() ? "text-danger" : "text-warn")}>{new Date(x.expiry) < new Date() ? "Expired" : x.expiry}</b></li>)}</ul> : <p className="text-sm text-ink-3">Nothing expires soon.</p>}
          </Card>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Total sales" value={inr(s.sales)} />
        <Stat label="Platform commission" value={inr(s.commission)} />
        <Stat label="Net earnings" value={inr(s.net)} tone="green" />
        <Stat label="Completed / cancelled" value={`${s.completed} / ${s.cancelled}`} />
      </div>
      {d.recent.length > 0 && (
        <Card className="p-4">
          <h2 className="mb-2 font-bold">Finished orders</h2>
          <ul className="divide-y divide-line text-sm">{d.recent.map((o) => <li key={o.id} className="flex flex-wrap justify-between gap-2 py-2"><span><b>#{o.code}</b>, {fmtDate(o.createdAt)}</span><span><Badge tone={statusTone(o.status)}>{statusLabel(o.status)}</Badge> {inr(o.total)}</span></li>)}</ul>
        </Card>
      )}
    </div>
  );
}
