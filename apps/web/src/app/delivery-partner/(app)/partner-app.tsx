"use client";
import { api } from "@/components/client/fetcher";
import { Map } from "@/components/client/map";
import { beep, useRealtime } from "@/components/client/realtime";
import { useToast } from "@/components/client/toast";
import { Countdown } from "@/components/portal/countdown";
import { Card, Skeleton } from "@/components/ui";
import { cn, inr } from "@/lib/utils";
import { MapPin, Navigation, Phone, Star, Store } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

interface Pt { lat: number; lng: number }
interface S {
  partner: { name: string; online: boolean; kycStatus: string; rating: string; lat: number | null; lng: number | null };
  offer: { id: number; orderId: number; expiresAt: string; pickupKm: string; dropKm: string; totalKm: number; etaMins: number; earningsEstimate: string; vendorName: string; vendorAddress: string; area: string; collectAmount: string } | null;
  active: { orderId: number; code: string; status: string; earnings: string; arrivedAtPharmacy: boolean; pickup: { name: string; address: string; phone: string } & Pt; drop: { name: string; address: string; instructions: string | null; phoneMasked: string | null } & Pt; collect: string } | null;
  failed: { orderId: number; code: string } | null;
  earnings: { today: string; todayCount: number; week: string; month: string; pending: string };
}

const nav = (p: Pt) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving`;

const STEPS = ["Go to the pharmacy", "Pick up the order", "Go to the customer", "Hand over the order"];

/** 0 to the pharmacy, 1 at the pharmacy, 2 to the customer, 3 at the customer. */
function stepOf(a: NonNullable<S["active"]>) {
  if (a.status === "arrived_at_customer") return 3;
  if (a.status === "picked_up" || a.status === "out_for_delivery") return 2;
  return a.arrivedAtPharmacy || a.status === "arrived_at_pharmacy" ? 1 : 0;
}

/** The one thing to do next: big enough to hit with a glove. */
function BigButton({ tone = "go", className, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "go" | "blue" | "stop" }) {
  return <button {...rest} className={cn("flex h-14 w-full items-center justify-center rounded-2xl text-lg font-bold disabled:opacity-40", tone === "go" ? "bg-[#168048] text-white" : tone === "blue" ? "bg-brand-600 text-white" : "border-2 border-danger bg-white text-danger", className)} />;
}

function Place({ icon, title, address, children }: { icon: ReactNode; title: string; address: string; children: ReactNode }) {
  return (
    <Card className="p-4">
      <div className="flex gap-3">{icon}<div className="min-w-0"><div className="text-lg font-bold leading-tight">{title}</div><p className="mt-1 text-[15px] text-ink-2">{address}</p></div></div>
      <div className="mt-3 grid grid-cols-2 gap-2">{children}</div>
    </Card>
  );
}
const act2 = "flex h-12 items-center justify-center gap-2 rounded-xl text-[15px] font-bold";

export function PartnerApp() {
  const toast = useToast();
  const [s, setS] = useState<S | null>(null);
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [failing, setFailing] = useState(false);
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
    setBusy(true);
    try {
      await api(url, { body });
      toast(ok);
      setOtp("");
      setFailing(false);
      await load();
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(false);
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

  const me = pos ?? (s?.partner.lat && s.partner.lng ? { lat: s.partner.lat, lng: s.partner.lng } : null);
  const a = s?.active ?? null;
  const step = a ? stepOf(a) : 0;
  const target = a ? (step < 2 ? a.pickup : a.drop) : null;
  const points = useMemo(
    () => [...(target ? [{ lat: target.lat, lng: target.lng, kind: step < 2 ? ("store" as const) : ("home" as const), label: target.name }] : []), ...(me ? [{ ...me, kind: "rider" as const, label: "You" }] : [])],
    [target?.lat, target?.lng, step, me?.lat, me?.lng], // eslint-disable-line react-hooks/exhaustive-deps -- the objects are new after every load
  );

  if (!s) return <Skeleton className="m-4 h-96" />;

  if (a) {
    const go = (action: string, ok: string, extra?: object) => call(`/api/v1/delivery/orders/${a.orderId}`, { action, ...extra }, ok);
    const code = (label: string) => (
      <label className="block text-[15px] font-semibold">{label}
        <input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="off" className="mt-1.5 h-14 w-full rounded-2xl border-2 border-line bg-white text-center text-2xl font-bold tracking-[0.35em] focus:border-brand-600 focus:outline-none" />
      </label>
    );
    return (
      <>
        <header className="bg-white px-4 pb-4" style={{ paddingTop: "calc(var(--safe-top) + 1rem)" }}>
          <div className="flex items-baseline justify-between gap-3"><h1 className="text-xl font-extrabold">{STEPS[step]}</h1><b className="text-brand-700">{inr(a.earnings)}</b></div>
          <div className="mt-3 flex gap-1.5" role="img" aria-label={`Step ${step + 1} of 4`}>{STEPS.map((x, i) => <i key={x} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-brand-600" : "bg-brand-100")} />)}</div>
        </header>
        <Map key={step} className={cn("w-full rounded-none! border-x-0!", step === 0 || step === 2 ? "h-60" : "h-36")} points={points} />
        <div className="flex-1 space-y-3 p-4">
          {step < 2 ? (
            <Place icon={<Store className="mt-0.5 size-6 shrink-0 text-brand-600" aria-hidden />} title={a.pickup.name} address={a.pickup.address}>
              <a href={nav(a.pickup)} target="_blank" className={cn(act2, "bg-brand-600 text-white")}><Navigation className="size-5" aria-hidden /> Directions</a>
              <a href={`tel:${a.pickup.phone}`} className={cn(act2, "bg-brand-50 text-brand-700")}><Phone className="size-5" aria-hidden /> Call</a>
            </Place>
          ) : (
            <Place icon={<MapPin className="mt-0.5 size-6 shrink-0 text-danger" aria-hidden />} title={a.drop.name} address={a.drop.address}>
              <a href={nav(a.drop)} target="_blank" className={cn(act2, "col-span-2 bg-brand-600 text-white")}><Navigation className="size-5" aria-hidden /> Directions</a>
              {a.drop.phoneMasked && <p className="col-span-2 text-sm text-ink-3">Phone {a.drop.phoneMasked}. The number is hidden; support can call the customer for you.</p>}
            </Place>
          )}
          {step >= 2 && a.drop.instructions && <p className="rounded-2xl bg-warn-bg px-4 py-3 text-[15px] font-semibold text-warn">Customer note: {a.drop.instructions}</p>}
          {step >= 2 && Number(a.collect) > 0 && <p className="rounded-2xl bg-warn-bg px-4 py-3 text-lg font-extrabold text-warn">Collect {inr(a.collect)} in cash</p>}
          <p className="px-1 text-sm text-ink-3">Order #{a.code}</p>
        </div>
        <div className="sticky bottom-[calc(57px+var(--safe-bottom))] z-20 space-y-3 border-t border-line bg-white p-4">
          {step === 0 && (a.status === "going_to_pickup" ? (
            <BigButton disabled={busy} onClick={() => go("arrived_at_pharmacy", "Now collect the order")}>I have arrived</BigButton>
          ) : (
            <>
              <BigButton tone="blue" disabled={busy} onClick={() => go("going_to_pickup", "The pharmacy knows you are coming")}>I am on my way</BigButton>
              <button disabled={busy} onClick={() => go("arrived_at_pharmacy", "Now collect the order")} className="h-10 w-full text-[15px] font-semibold text-ink-2">I am already there</button>
            </>
          ))}
          {step === 1 && <>{code("Pickup code from the pharmacy")}<BigButton disabled={busy || otp.length < 4} onClick={() => go("pickup", "Picked up. Go to the customer", { otp })}>I have the order</BigButton></>}
          {step === 2 && <BigButton disabled={busy} onClick={() => go("arrived_at_customer", "Ask the customer for the code")}>I have arrived</BigButton>}
          {step === 3 && <>{code("Delivery code from the customer")}<BigButton disabled={busy || otp.length < 4} onClick={() => go("deliver", "Delivered. Earnings added", { otp })}>Delivered</BigButton></>}
          {step >= 2 && (failing ? (
            <div className="space-y-2 text-center">
              <p className="text-[15px] font-semibold">Customer not reachable? You will return the order to the pharmacy.</p>
              <BigButton tone="stop" disabled={busy} onClick={() => go("fail", "Reported. Please return the order", { reason: "Customer not reachable" })}>Yes, I could not deliver</BigButton>
              <button onClick={() => setFailing(false)} className="h-10 w-full text-[15px] font-semibold text-ink-2">Back</button>
            </div>
          ) : (
            <button onClick={() => setFailing(true)} className="h-9 w-full text-[15px] font-semibold text-ink-3">I can&apos;t deliver this order</button>
          ))}
        </div>
      </>
    );
  }

  if (s.offer) {
    const o = s.offer;
    return (
      <>
        <Map key="offer" className="min-h-44 w-full flex-1 rounded-none! border-0!" points={points} />
        <div className="relative -mt-6 rounded-t-3xl bg-white px-5 pb-6 pt-5 shadow-pop">
          <div className="flex items-center justify-between text-lg"><h1 className="font-bold">New delivery</h1><Countdown to={o.expiresAt} onEnd={() => void load()} /></div>
          <div className="mt-1 text-[52px] font-extrabold leading-tight tracking-tight">{inr(o.earningsEstimate)}</div>
          <p className="text-[15px] text-ink-2">{o.totalKm} km in total, about {o.etaMins} min</p>
          <dl className="mt-4 space-y-2.5 text-[15px]">
            <div className="flex gap-3"><Store className="size-5 shrink-0 text-brand-600" aria-hidden /><div><dt className="font-bold">{o.vendorName}, {o.pickupKm} km away</dt><dd className="text-ink-3">{o.vendorAddress}</dd></div></div>
            <div className="flex gap-3"><MapPin className="size-5 shrink-0 text-danger" aria-hidden /><div><dt className="font-bold">Deliver to PIN {o.area}, {o.dropKm} km further</dt><dd className="text-ink-3">{Number(o.collectAmount) > 0 ? `Collect ${inr(o.collectAmount)} in cash` : "Already paid, no cash"}</dd></div></div>
          </dl>
          <BigButton className="mt-5 h-16 text-xl" disabled={busy} onClick={() => call(`/api/v1/delivery/offers/${o.id}`, { accept: true }, "Accepted. Go to the pharmacy")}>Accept</BigButton>
          <button disabled={busy} onClick={() => call(`/api/v1/delivery/offers/${o.id}`, { accept: false, reason: "declined" }, "Rejected")} className="mt-2 h-11 w-full text-base font-semibold text-ink-2">Reject</button>
        </div>
      </>
    );
  }

  const approved = s.partner.kycStatus === "approved";
  return (
    <>
      <header className="bg-brand-600 px-5 pb-5 text-white" style={{ paddingTop: "calc(var(--safe-top) + 1.25rem)" }}>
        <div className="flex items-center justify-between text-[15px]"><b>{s.partner.name}</b><span className="flex items-center gap-1 font-semibold"><Star className="size-4 fill-current" aria-hidden /> {s.partner.rating}</span></div>
        <p className="mt-5 text-[15px] text-white/90">Earned today</p>
        <div className="text-[48px] font-extrabold leading-tight tracking-tight">{inr(s.earnings.today)}</div>
        <p className="text-[15px] text-white/90">{s.earnings.todayCount} {Number(s.earnings.todayCount) === 1 ? "delivery" : "deliveries"} today, {inr(s.earnings.week)} this week</p>
      </header>
      {s.failed && (
        <div className="m-4 mb-0 space-y-3 rounded-2xl bg-warn-bg p-4 text-warn">
          <p className="font-semibold">Return order #{s.failed.code} to the pharmacy.</p>
          <BigButton tone="blue" disabled={busy} onClick={() => call(`/api/v1/delivery/orders/${s.failed!.orderId}`, { action: "return_to_vendor" }, "Returned to the pharmacy")}>I have returned it</BigButton>
        </div>
      )}
      <Map key="wait" className="min-h-52 w-full flex-1 rounded-none! border-0!" points={points} />
      <div className="space-y-3 bg-white p-4">
        <p className="text-center text-base font-bold" role="status">{!approved ? (s.partner.kycStatus === "pending" ? "We are checking your documents. You can go online after that." : "Your account can't take deliveries. Please contact support.") : s.partner.online ? "You are online. Looking for orders near you" : "You are offline"}</p>
        {s.partner.online ? <BigButton tone="stop" disabled={busy} onClick={toggle}>Go offline</BigButton> : <BigButton disabled={busy || !approved} onClick={toggle}>Go online</BigButton>}
        {s.partner.online && <p className="text-center text-sm text-ink-3 [@media(max-height:680px)]:hidden">Keep this screen open. You will hear a sound for a new order.</p>}
      </div>
    </>
  );
}
