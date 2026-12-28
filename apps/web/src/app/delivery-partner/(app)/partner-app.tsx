"use client";
import { api } from "@/components/client/fetcher";
import { Map } from "@/components/client/map";
import { beep, useRealtime } from "@/components/client/realtime";
import { useToast } from "@/components/client/toast";
import { Countdown } from "@/components/portal/countdown";
import { LottieArt } from "@/components/portal/lottie-art";
import { PushBanner } from "@/components/portal/push-banner";
import { Sky } from "@/components/portal/sky";
import { Card, Skeleton } from "@/components/ui";
import { cn, fmtDate, inr, statusLabel } from "@/lib/utils";
import { ChevronRight, MapPin, Navigation, Phone, Star, Store, UserCheck } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

interface Pt { lat: number; lng: number }
interface S {
  partner: { name: string; online: boolean; kycStatus: string; rating: string; lat: number | null; lng: number | null };
  offer: { id: number; orderId: number; expiresAt: string; pickupKm: string; dropKm: string; totalKm: number; etaMins: number; earningsEstimate: string; vendorName: string; vendorAddress: string; area: string; collectAmount: string } | null;
  /** Request that another rider accepted first */
  missed: { id: number; vendorName: string | null } | null;
  active: { orderId: number; code: string; status: string; earnings: string; arrivedAtPharmacy: boolean; pickup: { name: string; address: string; phone: string } & Pt; drop: { name: string; address: string; instructions: string | null; phone: string | null } & Pt; collect: string } | null;
  failed: { orderId: number; code: string } | null;
  earnings: { today: string; todayCount: number; week: string; month: string; pending: string };
  history: { id: number; kind: string; amount: string; tip: string; createdAt: string }[];
}

const nav = (p: Pt) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving`;

/**
 * In the Android app a Google Maps web link loads inside the app and ends on its "You are offline" page, because Maps then
 * jumps to an address only Android understands. So there we open the Maps app itself, or any other map app if it is missing.
 */
function openMaps(e: React.MouseEvent, p: Pt) {
  const cap = (window as { Capacitor?: { getPlatform?: () => string } }).Capacitor;
  if (cap?.getPlatform?.() !== "android") return;
  e.preventDefault();
  window.location.href = `google.navigation:q=${p.lat},${p.lng}&mode=d`;
  setTimeout(() => {
    if (document.visibilityState === "visible" && document.hasFocus()) window.location.href = `geo:${p.lat},${p.lng}?q=${p.lat},${p.lng}`;
  }, 2000);
}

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

const SCOOTER = "/health/partners/delivery.svg#svgView(viewBox(-46,-2,312,178))";
const SKY = "linear-gradient(180deg, #1c4fd6 0%, #2f6be4 100%)";

/** Online or offline: the one switch of the home screen. */
function OnlineSwitch({ on, ...rest }: { on: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label="Take orders" {...rest} className={cn("flex h-11 items-center gap-2 rounded-full p-1 text-[15px] font-bold transition-colors disabled:opacity-60", on ? "bg-[#168048] pl-4" : "flex-row-reverse bg-white/20 pr-4")}>
      {on ? "Online" : "Offline"}<span className="size-9 rounded-full bg-white shadow" aria-hidden />
    </button>
  );
}

/** The time left to answer, as a line that gets shorter. */
function TimeBar({ to }: { to: string }) {
  const [secs] = useState(() => Math.max(1, (new Date(to).getTime() - Date.now()) / 1000));
  return <div className="h-1.5 overflow-hidden rounded-full bg-brand-100" aria-hidden><i className="time-bar block h-full rounded-full bg-brand-600" style={{ animationDuration: `${secs}s` }} /></div>;
}

const SEEN_MISSED = "nw_missed";

export function PartnerApp({ pushKey }: { pushKey: string | null }) {
  const toast = useToast();
  const [s, setS] = useState<S | null>(null);
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [failing, setFailing] = useState(false);
  const [pos, setPos] = useState<Pt | null>(null);
  const [seenMissed, setSeenMissed] = useState(() => { try { return Number(localStorage.getItem(SEEN_MISSED)) || 0; } catch { return 0; /* on the server, or storage blocked */ } });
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
  useRealtime({ delivery_request: () => void load(), delivery_taken: () => void load(), order_updated: () => void load() }, { onPoll: () => void load(), pollMs: 8000 });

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
      await load(); // for example: another rider was faster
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
        <Map key={step} className={cn("w-full rounded-none! border-0! [&_.leaflet-bottom]:bottom-5!", step === 0 || step === 2 ? "h-[clamp(12rem,31dvh,22rem)] [@media(max-height:680px)]:h-40" : "h-36")} points={points} />
        <div className="relative z-10 -mt-5 flex-1 space-y-3 rounded-t-3xl bg-bg-2 p-4 pt-5">
          {step >= 2 && (Number(a.collect) > 0 || a.drop.instructions) && (
            <div className="rounded-2xl bg-warn-bg px-4 py-3 text-warn">
              {Number(a.collect) > 0 && <p className="text-lg font-extrabold">Collect {inr(a.collect)} in cash</p>}
              {a.drop.instructions && <p className="text-[15px] font-semibold">Customer note: {a.drop.instructions}</p>}
            </div>
          )}
          {step < 2 ? (
            <Place icon={<Store className="mt-0.5 size-6 shrink-0 text-brand-600" aria-hidden />} title={a.pickup.name} address={a.pickup.address}>
              <a href={nav(a.pickup)} target="_blank" onClick={(e) => openMaps(e, a.pickup)} className={cn(act2, "bg-brand-600 text-white")}><Navigation className="size-5" aria-hidden /> Directions</a>
              <a href={`tel:${a.pickup.phone}`} className={cn(act2, "bg-brand-50 text-brand-700")}><Phone className="size-5" aria-hidden /> Call</a>
            </Place>
          ) : (
            <Place icon={<MapPin className="mt-0.5 size-6 shrink-0 text-danger" aria-hidden />} title={a.drop.name} address={a.drop.address}>
              <a href={nav(a.drop)} target="_blank" onClick={(e) => openMaps(e, a.drop)} className={cn(act2, !a.drop.phone && "col-span-2", "bg-brand-600 text-white")}><Navigation className="size-5" aria-hidden /> Directions</a>
              {a.drop.phone && <a href={`tel:${a.drop.phone}`} aria-label={`Call ${a.drop.name || "the customer"}`} className={cn(act2, "bg-brand-50 text-brand-700")}><Phone className="size-5" aria-hidden /> Call</a>}
              {a.drop.phone && <p className="col-span-2 text-sm text-ink-3">Customer number: <span className="font-semibold text-ink">{a.drop.phone}</span>. Use it only for this delivery.</p>}
            </Place>
          )}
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
        <div className="relative isolate overflow-hidden px-5 pb-12 text-white" style={{ background: SKY, paddingTop: "calc(var(--safe-top) + 1.25rem)" }}>
          <div className="absolute inset-0 -z-10"><Sky /></div>
          <h1 className="text-lg font-bold">New delivery</h1>
          <p className="text-[15px] text-white/90">The first rider to accept gets it</p>
          <p className="mt-3 text-[15px] text-white/90">You will earn</p>
          <div className="text-[56px] font-extrabold leading-tight tracking-tight">{inr(o.earningsEstimate)}</div>
          <div className="mt-2 flex flex-wrap gap-2 text-[15px] font-semibold"><span className="rounded-full bg-white/20 px-3 py-1">{o.totalKm} km in total</span><span className="rounded-full bg-white/20 px-3 py-1">About {o.etaMins} min</span><span className={cn("rounded-full px-3 py-1", Number(o.collectAmount) > 0 ? "bg-white text-warn" : "bg-white/20")}>{Number(o.collectAmount) > 0 ? `Collect ${inr(o.collectAmount)} cash` : "Already paid"}</span></div>
        </div>
        <div className="relative z-10 -mt-6 flex flex-1 flex-col rounded-t-3xl bg-white px-5 pb-5 pt-5">
          <TimeBar key={o.id} to={o.expiresAt} />
          <div className="mt-2 flex justify-between text-[15px] text-ink-2"><span>Time to answer</span><Countdown to={o.expiresAt} onEnd={() => void load()} /></div>
          <dl className="mt-5 text-[15px]">
            <div className="relative flex gap-3 pb-5">
              <i className="absolute bottom-1 left-[19px] top-11 border-l-2 border-dashed border-line" aria-hidden />
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50"><Store className="size-5 text-brand-600" aria-hidden /></span>
              <div className="min-w-0"><dt className="font-bold">{o.vendorName}</dt><dd className="text-ink-3">{o.vendorAddress}</dd><dd className="mt-0.5 font-semibold text-ink-2">{o.pickupKm} km away</dd></div>
            </div>
            <div className="flex gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-danger-bg"><MapPin className="size-5 text-danger" aria-hidden /></span>
              <div><dt className="font-bold">Customer in PIN {o.area}</dt><dd className="mt-0.5 font-semibold text-ink-2">{o.dropKm} km further</dd></div>
            </div>
          </dl>
        </div>
        <div className="sticky bottom-[calc(57px+var(--safe-bottom))] z-20 bg-white px-5 pb-3 pt-2">
          <BigButton className="h-16 text-xl" disabled={busy} onClick={() => call(`/api/v1/delivery/offers/${o.id}`, { accept: true }, "Accepted. Go to the pharmacy")}>Accept</BigButton>
          <button disabled={busy} onClick={() => call(`/api/v1/delivery/offers/${o.id}`, { accept: false, reason: "declined" }, "Rejected")} className="mt-1 h-10 w-full text-base font-semibold text-ink-2">Reject</button>
        </div>
      </>
    );
  }

  if (s.missed && s.missed.id > seenMissed) {
    const { id, vendorName } = s.missed;
    return (
      <div className="flex min-h-[70dvh] flex-1 flex-col items-center justify-center bg-white px-6 text-center" role="alert">
        <span className="grid size-20 place-items-center rounded-full bg-warn-bg text-warn"><UserCheck className="size-10" aria-hidden /></span>
        <h1 className="mt-5 text-2xl font-extrabold leading-tight">Already picked by another rider</h1>
        <p className="mt-2 max-w-xs text-base text-ink-2">{vendorName ? `The order at ${vendorName} is taken.` : "This order is taken."} The next one will come soon.</p>
        <BigButton className="mt-8 max-w-xs" tone="blue" onClick={() => { setSeenMissed(id); try { localStorage.setItem(SEEN_MISSED, String(id)); } catch { /* storage blocked */ } }}>OK</BigButton>
      </div>
    );
  }

  const approved = s.partner.kycStatus === "approved";
  const on = s.partner.online;
  const [title, text] = !approved
    ? s.partner.kycStatus === "pending" ? ["We are checking your documents", "You can go online after that."] : ["Your account can't take deliveries", "Please contact support."]
    : on ? ["Looking for orders near you", "Keep this screen open. You will hear a sound for a new order."] : ["You are offline", "Go online to get orders near you."];
  return (
    <>
      <header className="relative isolate overflow-hidden px-5 pb-16 text-white" style={{ background: SKY, paddingTop: "calc(var(--safe-top) + 1rem)" }}>
        <div className="absolute inset-0 -z-10"><Sky /></div>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0"><b className="block truncate text-lg leading-tight">{s.partner.name}</b><span className="mt-0.5 flex items-center gap-1 text-[15px] font-semibold"><Star className="size-4 fill-current" aria-hidden /> {s.partner.rating}</span></div>
          {approved && <OnlineSwitch on={on} disabled={busy} onClick={toggle} />}
        </div>
        <div className="mx-auto mt-2 h-[clamp(8rem,24dvh,13rem)] max-w-xs">
          {on ? <LottieArt src="/animations/delivery-scooter.json" poster={SCOOTER} className="h-full w-full" /> : <img src={SCOOTER} alt="" className="h-full w-full object-contain" /> /* eslint-disable-line @next/next/no-img-element -- small SVG */}
        </div>
        <div className="mt-2 text-center" role="status"><h1 className="text-[22px] font-extrabold leading-tight">{title}</h1><p className="mx-auto mt-1.5 max-w-xs text-[15px] text-white/90">{text}</p></div>
      </header>
      <div className="relative z-10 -mt-10 flex-1 space-y-4 px-4 pb-4">
        {approved && <PushBanner publicKey={pushKey} />}
        {s.failed && (
          <div className="space-y-3 rounded-3xl bg-warn-bg p-4 text-warn">
            <p className="font-semibold">Return order #{s.failed.code} to the pharmacy.</p>
            <BigButton tone="blue" disabled={busy} onClick={() => call(`/api/v1/delivery/orders/${s.failed!.orderId}`, { action: "return_to_vendor" }, "Returned to the pharmacy")}>I have returned it</BigButton>
          </div>
        )}
        <Link href="/delivery-partner/earnings" className="block rounded-3xl bg-white p-5 shadow-card">
          <div className="flex items-end justify-between gap-3">
            <div><div className="text-[15px] text-ink-2">Earned today</div><div className="text-[40px] font-extrabold leading-tight tracking-tight">{inr(s.earnings.today)}</div></div>
            <ChevronRight className="mb-3 size-5 text-ink-3" aria-hidden />
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3">
            {[["Deliveries", String(s.earnings.todayCount)], ["This week", inr(s.earnings.week)], ["To be paid", inr(s.earnings.pending)]].map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-sm text-ink-3">{k}</dt><dd className="truncate text-lg font-bold">{v}</dd></div>)}
          </dl>
        </Link>
        {s.history.length > 0 && (
          <section className="rounded-3xl bg-white px-5 pb-1 pt-4 shadow-card">
            <h2 className="font-bold">Latest earnings</h2>
            <ul className="divide-y divide-line">
              {s.history.slice(0, 3).map((h) => <li key={h.id} className="flex items-center justify-between gap-3 py-3 text-[15px]"><span><span className="block font-medium">{statusLabel(h.kind)}</span><span className="block text-sm text-ink-3">{fmtDate(h.createdAt)}</span></span><b>{inr(Number(h.amount) + Number(h.tip))}</b></li>)}
            </ul>
          </section>
        )}
      </div>
      {!on && approved && <div className="sticky bottom-[calc(57px+var(--safe-bottom))] z-20 border-t border-line bg-white p-4"><BigButton disabled={busy} onClick={toggle}>Go online</BigButton></div>}
    </>
  );
}
