"use client";
import { useAdminSave } from "@/components/portal/use-admin-save";
import { Badge, Button, Card, Field, Input } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { OperationsSettings, OrdersPaused, Surge } from "@medical/core";
import { useState, type ReactNode } from "react";

/** ISO time ↔ the value of a datetime-local input, in the admin's own time zone. */
const toLocal = (iso: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const toIso = (local: string) => (local ? new Date(local).toISOString() : "");

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", on ? "bg-brand-600" : "bg-[#c3ccc7]")}>
      <span className={cn("absolute left-1 top-1 size-5 rounded-full bg-white transition-transform", on && "translate-x-5")} />
    </button>
  );
}

function Preview({ tone, title, text }: { tone: string; title: string; text: string }) {
  return (
    <div className={cn("rounded-lg px-3 py-2 text-center", tone)}>
      <div className="text-[11px] font-medium text-ink-3">Customers see now</div>
      <div className="text-sm font-bold">{title}</div>
      <div className="text-xs text-ink-2">{text}</div>
    </div>
  );
}

/** A switch whose timer has run out is really off: show and save it that way. */
function settled({ surge, orders }: OperationsSettings): OperationsSettings {
  const past = (iso: string) => !!iso && new Date(iso) <= new Date();
  return { surge: past(surge.until) ? { ...surge, enabled: false, until: "" } : surge, orders: past(orders.resumeAt) ? { ...orders, paused: false, resumeAt: "" } : orders };
}

export function OperationsForm({ initial: stored, live, freeAbove }: { initial: OperationsSettings; live: { surge: Surge | null; paused: OrdersPaused | null }; freeAbove: number }) {
  const { save, busy } = useAdminSave();
  const initial = settled(stored);
  const [d, setD] = useState(initial);
  const s = d.surge;
  const o = d.orders;
  const surge = (p: Partial<OperationsSettings["surge"]>) => setD({ ...d, surge: { ...s, ...p } });
  const orders = (p: Partial<OperationsSettings["orders"]>) => setD({ ...d, orders: { ...o, ...p } });
  const dirty = JSON.stringify(d) !== JSON.stringify(initial);
  // Switching on again after the time has passed would otherwise be refused for a date in the past.
  const fresh = (iso: string) => (iso && new Date(iso) > new Date() ? iso : "");
  const submit = (
    <div className="flex items-center gap-3">
      <Button loading={busy} disabled={!dirty} onClick={() => void save({ action: "operations.save", ...d }, "Saved")}>Save</Button>
      {dirty && <span className="text-sm font-medium text-warn">Not saved yet: customers do not see this change.</span>}
    </div>
  );
  const head = (title: string, body: string, badge: ReactNode, control: ReactNode) => (
    <div className="flex items-start justify-between gap-4">
      <div>
        <h2 className="flex items-center gap-2 font-bold">{title} {badge}</h2>
        <p className="mt-0.5 text-sm text-ink-3">{body}</p>
      </div>
      {control}
    </div>
  );
  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-4 md:p-5">
        {head("Surge charge", "Adds an extra amount to the delivery charge.", live.surge ? <Badge tone="amber">On now</Badge> : <Badge>Off</Badge>, <Switch label="Surge charge" on={s.enabled} onChange={(enabled) => surge({ enabled, until: fresh(s.until) })} />)}
        {live.surge && <Preview tone="bg-[#fff0c7]" title={live.surge.title} text={live.surge.text} />}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Surge charge (₹)"><Input type="number" min={1} max={500} value={s.fee} onChange={(e) => surge({ fee: Number(e.target.value) || 0 })} /></Field>
          <Field label="No surge from order value (₹)" hint="0 = every order pays it"><Input type="number" min={0} value={s.avoidAbove} onChange={(e) => surge({ avoidAbove: Number(e.target.value) || 0 })} /></Field>
          <Field label="Ends at (optional)" hint="Turns off by itself"><Input type="datetime-local" value={toLocal(s.until)} onChange={(e) => surge({ until: toIso(e.target.value) })} /></Field>
        </div>
        {freeAbove > 0 && (s.avoidAbove === 0 || s.avoidAbove > freeAbove) && (
          <p className="rounded-lg bg-warn-bg px-3 py-2 text-xs text-warn">Orders above ₹{freeAbove} normally get free delivery. With this setting, {s.avoidAbove === 0 ? "they" : `those below ₹${s.avoidAbove}`} still pay the ₹{s.fee} surge charge.</p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Message (optional)" hint="Leave empty for an automatic message"><Input maxLength={80} value={s.title} onChange={(e) => surge({ title: e.target.value })} /></Field>
          <Field label="Second line (optional)"><Input maxLength={120} value={s.text} onChange={(e) => surge({ text: e.target.value })} /></Field>
        </div>
        {submit}
      </Card>

      <Card className="space-y-4 p-4 md:p-5">
        {head("Accept new orders", "Switch off to stop new medicine orders. Orders already placed continue as normal.", live.paused ? <Badge tone="red">Stopped now</Badge> : <Badge tone="green">Accepting</Badge>, <Switch label="Accept new orders" on={!o.paused} onChange={(on) => orders({ paused: !on, resumeAt: fresh(o.resumeAt) })} />)}
        {live.paused && <Preview tone="bg-[#fde0db]" title={live.paused.title} text={live.paused.text} />}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Open again at (optional)" hint="Starts accepting by itself"><Input type="datetime-local" value={toLocal(o.resumeAt)} onChange={(e) => orders({ resumeAt: toIso(e.target.value) })} /></Field>
          <Field label="Message (optional)" hint="Leave empty for an automatic message"><Input maxLength={80} value={o.title} placeholder="We are not accepting orders right now" onChange={(e) => orders({ title: e.target.value })} /></Field>
          <Field label="Second line (optional)"><Input maxLength={160} value={o.text} onChange={(e) => orders({ text: e.target.value })} /></Field>
        </div>
        {submit}
      </Card>
    </div>
  );
}
