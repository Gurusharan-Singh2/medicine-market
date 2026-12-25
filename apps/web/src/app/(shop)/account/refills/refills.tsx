"use client";
import { api } from "@/components/client/fetcher";
import { enablePush, pushState, type PushState } from "@/components/client/push";
import { RefillOrderButton } from "@/components/client/refill-order-button";
import { useToast } from "@/components/client/toast";
import { ProductThumb } from "@/components/shop/product-card";
import { Badge, Card, Select } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { CustomerRefill, RefillChannels } from "@medical/core";
import { Bell, Mail, MessageCircle, MessageSquareText } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50", on ? "bg-brand-600" : "bg-[#c3ccc7]")}>
      <span className={cn("absolute left-1 top-1 size-5 rounded-full bg-white transition-transform", on && "translate-x-5")} />
    </button>
  );
}

const leftText = (n: number) => (n < 0 ? "May have finished" : n === 0 ? "May finish today" : n === 1 ? "May finish tomorrow" : `May finish in about ${n} days`);

export function RefillItem({ r, discountPct }: { r: CustomerRefill; discountPct: number }) {
  const router = useRouter();
  const toast = useToast();
  const [on, setOn] = useState(r.active);
  const [busy, setBusy] = useState(false);
  async function save(active: boolean, cycleDays?: number | null) {
    const before = on;
    setOn(active);
    setBusy(true);
    try {
      await api("/api/v1/refills", { method: "PUT", body: { productId: r.productId, active, ...(cycleDays !== undefined ? { cycleDays } : {}) } });
      if (active !== before) toast(active ? "Reminder is on" : "Reminder is off");
      router.refresh();
    } catch (e) {
      setOn(before);
      toast((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }
  const days = [...new Set([7, 10, 15, 20, 30, 45, 60, 90, ...(r.customDays ? [r.customDays] : [])])].sort((a, b) => a - b);
  const known = r.regular || r.customDays !== null || on;
  return (
    <Card className="p-3 sm:p-4">
      <div className="flex gap-3">
        <Link href={`/medicine/${r.slug}`} className="w-16 shrink-0"><ProductThumb name={r.name} form={r.form} imageUrl={r.imageUrl} className="h-16" /></Link>
        <div className="min-w-0 flex-1">
          <Link href={`/medicine/${r.slug}`} className="line-clamp-2 text-sm font-semibold leading-tight">{r.name}</Link>
          <p className="mt-0.5 text-xs text-ink-3">{r.packSize} · you last ordered {r.lastQty}</p>
          {known && <p className={cn("mt-1 text-sm font-semibold", r.daysLeft <= 5 ? "text-warn" : "text-ink-2")}>{leftText(r.daysLeft)}</p>}
          {on && discountPct > 0 && <Badge tone="green" className="mt-1">{discountPct}% off for you</Badge>}
          {r.rxRequired && <p className="mt-1 text-xs text-ink-3">Needs a valid prescription</p>}
        </div>
        <RefillOrderButton productIds={[r.productId]} variant={known && r.daysLeft <= 5 ? "primary" : "outline"} />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-3">
        <div className="flex items-center gap-2.5 text-sm font-medium"><Switch on={on} disabled={busy} onChange={(v) => void save(v)} label={`Remind me about ${r.name}`} /> Remind me</div>
        {on && (
          <label className="flex items-center gap-2 text-sm text-ink-2">
            Lasts
            <Select className="h-9 w-auto" value={r.customDays ?? ""} disabled={busy} onChange={(e) => void save(true, e.target.value ? Number(e.target.value) : null)}>
              <option value="">{r.customDays ? "Work it out for me" : `about ${r.cycleDays} days`}</option>
              {days.map((d) => <option key={d} value={d}>{d} days</option>)}
            </Select>
          </label>
        )}
      </div>
    </Card>
  );
}

const PUSH_HINT: Record<PushState, string> = {
  on: "On for this device",
  off: "Free. Your browser will ask for permission",
  blocked: "Blocked in your browser. Allow notifications for this site in the browser settings",
  unsupported: "This browser cannot show notifications",
  ios: "On iPhone: tap Share, then Add to Home Screen, and open the site from there",
};

export function Channels({ initial, publicKey, available, phone, email }: { initial: RefillChannels; publicKey: string | null; available: Record<keyof RefillChannels, boolean>; phone: string | null; email: string | null }) {
  const toast = useToast();
  const [c, setC] = useState(initial);
  const [push, setPush] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void pushState().then(setPush); }, []);

  async function change(k: keyof RefillChannels, v: boolean) {
    const before = c;
    setBusy(true);
    try {
      if (k === "push" && v && push !== "on") {
        const s = await enablePush(publicKey!);
        setPush(s);
        if (s !== "on") return;
      }
      const next = { ...c, [k]: v };
      setC(next);
      await api("/api/v1/refills/preferences", { method: "PUT", body: next });
    } catch (e) {
      setC(before);
      toast((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }
  const pushOn = c.push && push === "on";
  const rows = [
    { k: "push" as const, icon: Bell, name: "Notification on this device", hint: push ? PUSH_HINT[pushOn || push !== "on" ? push : "off"] : "", on: pushOn, off: !push || !["on", "off"].includes(push) },
    { k: "sms" as const, icon: MessageSquareText, name: "SMS", hint: phone ? `To +91 ${phone}` : "Add your phone number in Profile details", on: c.sms && !!phone, off: !phone },
    { k: "whatsapp" as const, icon: MessageCircle, name: "WhatsApp", hint: phone ? `To +91 ${phone}` : "Add your phone number in Profile details", on: c.whatsapp && !!phone, off: !phone },
    { k: "email" as const, icon: Mail, name: "Email", hint: email ? `To ${email}` : "Add your email in Profile details", on: c.email && !!email, off: !email },
  ].filter((r) => available[r.k]);
  return (
    <Card className="p-4">
      <h2 className="font-bold">How should we remind you?</h2>
      <p className="mt-0.5 text-xs text-ink-3">Reminders always show in your notification list too. Messages never name your medicines.</p>
      <ul className="mt-2 divide-y divide-line">
        {rows.map((r) => (
          <li key={r.k} className="flex items-center gap-3 py-3">
            <r.icon className="size-5 shrink-0 text-ink-3" />
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{r.name}</span><span className="block text-xs text-ink-3">{r.hint}</span></span>
            <Switch on={r.on} disabled={busy || r.off} onChange={(v) => void change(r.k, v)} label={r.name} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
