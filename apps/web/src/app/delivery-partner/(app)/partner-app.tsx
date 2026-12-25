"use client";
import { api } from "@/components/client/fetcher";
import { Map } from "@/components/client/map";
import { beep, useRealtime } from "@/components/client/realtime";
import { useToast } from "@/components/client/toast";
import { Countdown } from "@/components/portal/countdown";
import { Badge, Button, Card, Input, Skeleton, Stat } from "@/components/ui";
import { inr, statusLabel } from "@/lib/utils";
import { Navigation, Phone, Store, MapPin, Power } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

interface Pt { lat: number; lng: number }
interface S {
  partner: { name: string; online: boolean; kycStatus: string; rating: string };
  offer: { id: number; orderId: number; expiresAt: string; pickupKm: string; dropKm: string; totalKm: number; etaMins: number; earningsEstimate: string; vendorName: string; vendorAddress: string; area: string; collectAmount: string } | null;
  active: { orderId: number; code: string; status: string; earnings: string; pickup: { name: string; address: string; phone: string } & Pt; drop: { name: string; address: string; instructions: string | null; phoneMasked: string | null } & Pt; collect: string } | null;
  failed: { orderId: number; code: string } | null;
  earnings: { today: string; todayCount: number; week: string; month: string; pending: string };
}

const nav = (p: Pt) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving`;

export function PartnerApp() {
  const toast = useToast();
  const [s, setS] = useState<S | null>(null);
  const [otp, setOtp] = useState("");
  const [pos, setPos] = useState<Pt | null>(null);
  const lastOffer = useRef<number | null>(null);
  const watchId = useRef<number | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<S>("/api/v1/delivery/state");
      if (r.offer && r.offer.id !== lastOffer.current) beep();
      lastOffer.current = r.offer?.id ?? null;
      setS(r);
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }, [toast]);
  useEffect(() => void load(), [load]);
  useRealtime({ delivery_request: () => void load(), order_updated: () => void load() }, { onPoll: () => void load(), pollMs: 8000 });

  // Track location only while online (never when offline). Browsers pause this in the background — see docs for native background tracking.
  useEffect(() => {
    const online = s?.partner.online;
    if (!online || !("geolocation" in navigator)) {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
      return;
    }
    if (watchId.current !== null) return;
    let last = 0;
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        const pt = { lat: p.coords.latitude, lng: p.coords.longitude };
        setPos(pt);
        if (Date.now() - last > 10000) {
          last = Date.now();
          void api("/api/v1/delivery/ping", { body: pt }).catch(() => {});
        }
      },
      () => toast("Location permission is needed while you're online", "err"),
      { enableHighAccuracy: true, maximumAge: 5000 },
    );
    return () => {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    };
  }, [s?.partner.online, toast]);

  const call = async (url: string, body: unknown, ok: string) => {
    try {
      await api(url, { body });
      toast(ok);
      setOtp("");
      await load();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  };

  async function toggle() {
    if (!s) return;
    const goOnline = !s.partner.online;
    if (goOnline && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (p) => void call("/api/v1/delivery/online", { online: true, lat: p.coords.latitude, lng: p.coords.longitude }, "You're online"),
        () => void call("/api/v1/delivery/online", { online: true }, "You're online (location unavailable — using last known)"),
        { timeout: 8000 },
      );
    } else await call("/api/v1/delivery/online", { online: goOnline }, goOnline ? "You're online" : "You're offline — location tracking stopped");
  }

  if (!s) return <Skeleton className="h-96" />;
  const a = s.active;
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Card className="flex items-center justify-between p-4">
        <div>
          <div className="font-bold">{s.partner.name}</div>
          <div className="text-xs text-ink-3">★ {s.partner.rating} · {s.partner.kycStatus === "approved" ? (s.partner.online ? "Online — receiving requests" : "Offline") : `Verification ${s.partner.kycStatus}`}</div>
        </div>
        <button onClick={toggle} disabled={s.partner.kycStatus !== "approved"} className={`flex h-11 items-center gap-2 rounded-full px-4 text-sm font-bold text-white disabled:opacity-40 ${s.partner.online ? "bg-brand-500" : "bg-ink-3"}`} aria-pressed={s.partner.online}>
          <Power className="size-4" /> {s.partner.online ? "Online" : "Go online"}
        </button>
      </Card>

      {s.offer && !a && (
        <Card className="border-2 border-brand-500 p-4 shadow-pop">
          <div className="mb-2 flex items-center justify-between"><Badge tone="green">New delivery request</Badge><span className="text-sm">Expires in <Countdown to={s.offer.expiresAt} onEnd={() => void load()} /></span></div>
          <div className="text-3xl font-extrabold">{inr(s.offer.earningsEstimate)}</div>
          <div className="text-xs text-ink-3">estimated earnings (plus any tip)</div>
          <div className="my-3 space-y-2 text-sm">
            <div className="flex gap-2"><Store className="size-4 shrink-0 text-teal-600" /><span><b>{s.offer.vendorName}</b><br />{s.offer.vendorAddress} · {s.offer.pickupKm} km away</span></div>
            <div className="flex gap-2"><MapPin className="size-4 shrink-0 text-brand-600" /><span>Drop area PIN {s.offer.area} · {s.offer.dropKm} km from pharmacy</span></div>
            <div className="text-xs text-ink-3">Total ≈ {s.offer.totalKm} km · ~{s.offer.etaMins} min{Number(s.offer.collectAmount) > 0 ? ` · Collect cash ${inr(s.offer.collectAmount)}` : " · Prepaid"}</div>
          </div>
          <div className="flex gap-2">
            <Button size="lg" className="flex-1" onClick={() => call(`/api/v1/delivery/offers/${s.offer!.id}`, { accept: true }, "Accepted — head to the pharmacy")}>Accept</Button>
            <Button size="lg" variant="outline" onClick={() => call(`/api/v1/delivery/offers/${s.offer!.id}`, { accept: false, reason: "declined" }, "Declined")}>Reject</Button>
          </div>
        </Card>
      )}

      {a && (
        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between"><b>Order #{a.code}</b><Badge tone="blue">{statusLabel(a.status)}</Badge></div>
          <Map className="h-52" points={[{ ...a.pickup, kind: "store", label: a.pickup.name }, { ...a.drop, kind: "home", label: "Drop" }, ...(pos ? [{ ...pos, kind: "rider" as const, label: "You" }] : [])]} />
          {!["picked_up", "out_for_delivery", "arrived_at_customer"].includes(a.status) ? (
            <>
              <div className="flex gap-2 text-sm"><Store className="size-4 shrink-0 text-teal-600" /><span><b>Pickup: {a.pickup.name}</b><br />{a.pickup.address}</span></div>
              <div className="flex gap-2">
                <a href={nav(a.pickup)} target="_blank" className="flex flex-1 items-center justify-center gap-1 rounded-[10px] border border-line py-2 text-sm font-semibold"><Navigation className="size-4" /> Navigate</a>
                <a href={`tel:${a.pickup.phone}`} className="flex flex-1 items-center justify-center gap-1 rounded-[10px] border border-line py-2 text-sm font-semibold"><Phone className="size-4" /> Call pharmacy</a>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => call(`/api/v1/delivery/orders/${a.orderId}`, { action: "going_to_pickup" }, "Status updated")}>Going to pickup</Button>
                <Button size="sm" variant="secondary" onClick={() => call(`/api/v1/delivery/orders/${a.orderId}`, { action: "arrived_at_pharmacy" }, "Marked arrived")}>Arrived at pharmacy</Button>
              </div>
              <div className="flex gap-2"><Input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Pickup OTP from pharmacy" inputMode="numeric" /><Button onClick={() => call(`/api/v1/delivery/orders/${a.orderId}`, { action: "pickup", otp }, "Picked up")}>Picked up</Button></div>
            </>
          ) : (
            <>
              <div className="flex gap-2 text-sm"><MapPin className="size-4 shrink-0 text-brand-600" /><span><b>Deliver to {a.drop.name}</b><br />{a.drop.address}<br /><span className="text-xs text-ink-3">Phone {a.drop.phoneMasked} (masked — call via support)</span></span></div>
              {a.drop.instructions && <p className="rounded-lg bg-warn-bg px-3 py-2 text-sm font-semibold text-warn">Customer note: {a.drop.instructions}</p>}
              {Number(a.collect) > 0 && <div className="rounded-lg bg-warn-bg px-3 py-2 text-sm font-bold text-warn">Collect cash: {inr(a.collect)}</div>}
              <div className="flex gap-2">
                <a href={nav(a.drop)} target="_blank" className="flex flex-1 items-center justify-center gap-1 rounded-[10px] border border-line py-2 text-sm font-semibold"><Navigation className="size-4" /> Navigate</a>
                <Button variant="outline" className="flex-1" onClick={() => call(`/api/v1/delivery/orders/${a.orderId}`, { action: "arrived_at_customer" }, "Marked arrived")}>Arrived</Button>
              </div>
              <div className="flex gap-2"><Input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Customer delivery OTP" inputMode="numeric" /><Button onClick={() => call(`/api/v1/delivery/orders/${a.orderId}`, { action: "deliver", otp }, "Delivered! Earnings added")}>Delivered</Button></div>
              <Button variant="ghost" size="sm" onClick={() => call(`/api/v1/delivery/orders/${a.orderId}`, { action: "fail", reason: "Customer not reachable" }, "Reported failed delivery")}>Report failed delivery (customer not reachable)</Button>
            </>
          )}
          <p className="text-xs text-ink-3">Estimated earnings {inr(a.earnings)}. Medicines and prescriptions are not shown to protect customer privacy.</p>
        </Card>
      )}
      {s.failed && (
        <Card className="space-y-2 p-4 text-sm">
          <b>Order #{s.failed.code} — delivery failed</b>
          <p className="text-ink-3">Return the package to the pharmacy and confirm.</p>
          <Button size="sm" onClick={() => call(`/api/v1/delivery/orders/${s.failed!.orderId}`, { action: "return_to_vendor" }, "Returned to pharmacy")}>Returned to pharmacy</Button>
        </Card>
      )}
      {!a && !s.offer && s.partner.online && <Card className="p-6 text-center text-sm text-ink-3">Waiting for delivery requests nearby… keep this screen open. You&apos;ll hear an alert.</Card>}

      <div className="grid grid-cols-2 gap-3">
        <Stat label={`Today (${s.earnings.todayCount} deliveries)`} value={inr(s.earnings.today)} tone="green" />
        <Stat label="This week" value={inr(s.earnings.week)} />
        <Stat label="This month" value={inr(s.earnings.month)} />
        <Stat label="Pending payout" value={inr(s.earnings.pending)} />
      </div>
    </div>
  );
}
