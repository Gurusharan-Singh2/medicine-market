"use client";
import { api } from "@/components/client/fetcher";
import { beep, useRealtime } from "@/components/client/realtime";
import { useToast } from "@/components/client/toast";
import { Countdown } from "@/components/portal/countdown";
import { Badge, Button, Card, Skeleton, Stat, statusTone } from "@/components/ui";
import { fmtDate, inr, statusLabel } from "@/lib/utils";
import { AlertTriangle, BellRing, FileText, KeyRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

interface Item { name: string; qty: number; rx: boolean }
interface D {
  vendor: { name: string; kycStatus: string };
  stats: Record<string, number | string>;
  offers: { id: number; orderId: number; code: string; expiresAt: string; total: string; rxRequired: boolean; prescriptionId: number | null; items: Item[] }[];
  active: { id: number; code: string; status: string; total: string; pickupOtp: string; createdAt: string; rxRequired: boolean; prescriptionId: number | null; rxStatus: string | null; items: Item[] }[];
  recent: { id: number; code: string; status: string; total: string; createdAt: string }[];
  lowStock: { name: string; stock: number; reserved: number }[];
  expiring: { name: string; batchNo: string; expiry: string; qty: number }[];
}

const REJECT_REASONS = ["Item out of stock", "Store closing", "Cannot verify prescription", "Too busy right now"];

export function VendorDashboard() {
  const toast = useToast();
  const [d, setD] = useState<D | null>(null);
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
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">{d.vendor.name}</h1>
        {d.vendor.kycStatus !== "approved" && <Badge tone="amber">Verification {d.vendor.kycStatus} — you can&apos;t receive orders yet</Badge>}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Today's orders" value={s.today} />
        <Stat label="Pending / accepted" value={`${s.pending} / ${s.accepted}`} />
        <Stat label="Preparing / ready" value={`${s.preparing} / ${s.ready}`} />
        <Stat label="Completed / cancelled" value={`${s.completed} / ${s.cancelled}`} />
        <Stat label="Total sales" value={inr(s.sales)} />
        <Stat label="Platform commission" value={inr(s.commission)} />
        <Stat label="Net earnings" value={inr(s.net)} tone="green" />
        <Stat label="Pending settlement" value={inr(s.pendingSettlement)} />
      </div>

      <section>
        <h2 className="mb-2 flex items-center gap-2 font-bold"><BellRing className="size-4 text-warn" /> New order requests</h2>
        {!d.offers.length && <Card className="p-4 text-sm text-ink-3">No new requests. New orders appear here instantly with a sound alert.</Card>}
        <div className="grid gap-3 md:grid-cols-2">
          {d.offers.map((o) => (
            <Card key={o.id} className="border-warn/40 p-4">
              <div className="flex items-center justify-between"><b>#{o.code}</b><span className="text-sm">Accept within <Countdown to={o.expiresAt} onEnd={() => void load()} /></span></div>
              <ul className="my-2 text-sm text-ink-2">{o.items.map((i, k) => <li key={k}>{i.qty} × {i.name} {i.rx && <Badge tone="amber">Rx</Badge>}</li>)}</ul>
              <div className="mb-3 text-sm">Items value <b>{inr(o.total)}</b></div>
              {o.rxRequired && <p className="mb-2 flex items-center gap-1 text-xs text-warn"><FileText className="size-3.5" /> Prescription verified by a pharmacist</p>}
              {rejecting === o.id ? (
                <div className="flex flex-wrap gap-2">{REJECT_REASONS.map((r) => <Button key={r} size="sm" variant="outline" onClick={() => act(`/api/v1/vendor/offers/${o.id}`, { accept: false, reason: r }, "Order declined")}>{r}</Button>)}</div>
              ) : (
                <div className="flex gap-2">
                  <Button className="flex-1" onClick={() => act(`/api/v1/vendor/offers/${o.id}`, { accept: true }, "Order accepted")}>Accept</Button>
                  <Button variant="outline" onClick={() => setRejecting(o.id)}>Reject</Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-2 font-bold">Active orders</h2>
        {!d.active.length && <Card className="p-4 text-sm text-ink-3">No active orders.</Card>}
        <div className="grid gap-3 md:grid-cols-2">
          {d.active.map((o) => (
            <Card key={o.id} className="p-4">
              <div className="flex items-center justify-between"><b>#{o.code}</b><Badge tone={statusTone(o.status)}>{statusLabel(o.status)}</Badge></div>
              <ul className="my-2 text-sm text-ink-2">{o.items.map((i, k) => <li key={k}>{i.qty} × {i.name} {i.rx && <Badge tone="amber">Rx</Badge>}</li>)}</ul>
              {o.prescriptionId && (
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                  <a className="font-semibold text-brand-600" href={`/api/v1/files/prescription/${o.prescriptionId}`} target="_blank">View prescription</a>
                  <Badge tone={statusTone(o.rxStatus ?? "pending")}>{statusLabel(o.rxStatus ?? "pending")}</Badge>
                </div>
              )}
              <div className="mb-3 flex items-center gap-2 rounded-lg bg-bg-2 px-3 py-2 text-sm"><KeyRound className="size-4" /> Pickup OTP for the rider: <b className="tracking-widest">{o.pickupOtp}</b></div>
              {o.status === "rx_review" && o.prescriptionId && (
                <div className="mb-2 flex flex-wrap gap-2">
                  <span className="w-full text-xs text-ink-3">Your registered pharmacist can verify this prescription:</span>
                  <Button size="sm" onClick={() => act(`/api/v1/vendor/prescriptions/${o.prescriptionId}`, { action: "approved" }, "Prescription approved")}>Approve Rx</Button>
                  <Button size="sm" variant="outline" onClick={() => act(`/api/v1/vendor/prescriptions/${o.prescriptionId}`, { action: "needs_clarity", reason: "Please upload a clearer photo of the prescription" }, "Asked for a clearer prescription")}>Ask for clearer copy</Button>
                  <Button size="sm" variant="ghost" onClick={() => act(`/api/v1/vendor/prescriptions/${o.prescriptionId}`, { action: "rejected", reason: "Prescription is not valid for the medicines ordered" }, "Prescription rejected")}>Reject</Button>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {o.status === "vendor_accepted" && <Button size="sm" variant="secondary" onClick={() => act(`/api/v1/vendor/orders/${o.id}/status`, { status: "preparing" }, "Marked preparing")}>Start preparing</Button>}
                {!["rx_review"].includes(o.status) && <Button size="sm" onClick={() => act(`/api/v1/vendor/orders/${o.id}/status`, { status: "ready_for_pickup" }, "Marked ready for pickup")}>Ready for pickup</Button>}
              </div>
            </Card>
          ))}
        </div>
      </section>

      <div className="grid gap-3 md:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-bold"><AlertTriangle className="size-4 text-warn" /> Low stock</h2>
          {d.lowStock.length ? <ul className="space-y-1 text-sm">{d.lowStock.map((x, i) => <li key={i} className="flex justify-between"><span>{x.name}</span><span className="text-warn">{x.stock - x.reserved} left</span></li>)}</ul> : <p className="text-sm text-ink-3">All good.</p>}
        </Card>
        <Card className="p-4">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-bold"><AlertTriangle className="size-4 text-danger" /> Expiring within 45 days (expired batches are blocked from sale)</h2>
          {d.expiring.length ? <ul className="space-y-1 text-sm">{d.expiring.map((x, i) => <li key={i} className="flex justify-between"><span>{x.name} · {x.batchNo}</span><span className={new Date(x.expiry) < new Date() ? "text-danger" : "text-warn"}>{x.expiry} ({x.qty})</span></li>)}</ul> : <p className="text-sm text-ink-3">No batches expiring soon.</p>}
        </Card>
      </div>
      <Card className="p-4">
        <h2 className="mb-2 text-sm font-bold">Recent completed & cancelled</h2>
        <ul className="divide-y divide-line text-sm">{d.recent.map((o) => <li key={o.id} className="flex justify-between py-2"><span>#{o.code} · {fmtDate(o.createdAt)}</span><span><Badge tone={statusTone(o.status)}>{statusLabel(o.status)}</Badge> {inr(o.total)}</span></li>)}</ul>
      </Card>
    </div>
  );
}
