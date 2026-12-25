"use client";
import { useAdminSave } from "@/components/portal/use-admin-save";
import { Badge, Button, Card, Field, Input, Table, Td } from "@/components/ui";
import { inr } from "@/lib/utils";
import type { AppSettings, channelStatus, refillCustomers } from "@medical/core";
import { useState } from "react";

type Customer = Awaited<ReturnType<typeof refillCustomers>>[number];

const NEEDS = {
  push: ["Push", "Add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY"],
  sms: ["SMS", "Add MSG91_AUTH_KEY and MSG91_REFILL_TEMPLATE_ID"],
  email: ["Email", "Add SMTP_HOST, SMTP_USER, SMTP_PASS and SMTP_FROM"],
  whatsapp: ["WhatsApp", "Add WHATSAPP_TOKEN, WHATSAPP_PHONE_ID and WHATSAPP_REFILL_TEMPLATE"],
} as const;

function Discount({ c }: { c: Customer }) {
  const { save, busy } = useAdminSave();
  const [v, setV] = useState(String(c.discountPct));
  const pct = Number(v);
  const ok = v.trim() !== "" && pct >= 0 && pct <= 50;
  return (
    <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (ok) void save({ action: "refills.discount", userId: c.id, pct }, "Discount saved"); }}>
      <Input className="h-9 w-20" type="number" min={0} max={50} step="0.5" value={v} aria-label={`Discount for ${c.name ?? "customer"} in percent`} onChange={(e) => setV(e.target.value)} />
      <span className="text-sm">%</span>
      <Button size="sm" variant="outline" loading={busy} disabled={!ok || pct === c.discountPct}>Save</Button>
    </form>
  );
}

export function RefillAdmin({ settings, channels, customers, q }: { settings: AppSettings["refills"]; channels: ReturnType<typeof channelStatus>; customers: Customer[]; q: string }) {
  const { save, busy } = useAdminSave();
  const [s, setS] = useState(settings);
  const [confirming, setConfirming] = useState(false);
  const num = (k: "daysBefore" | "lastDaysBefore") => (e: { target: { value: string } }) => setS({ ...s, [k]: Number(e.target.value) });
  return (
    <>
      <Card className="space-y-4 p-4">
        <h2 className="font-bold">When to remind</h2>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.enabled} onChange={(e) => setS({ ...s, enabled: e.target.checked })} className="size-4 accent-brand-600" /> Send reminders every day</label>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="First reminder, days before" className="w-52"><Input type="number" min={1} max={15} value={s.daysBefore} onChange={num("daysBefore")} /></Field>
          <Field label="Last reminder, days before" className="w-52"><Input type="number" min={0} max={14} value={s.lastDaysBefore} onChange={num("lastDaysBefore")} /></Field>
          <Button className="h-11" loading={busy} disabled={JSON.stringify(s) === JSON.stringify(settings)} onClick={() => void save({ action: "refills.save", ...s })}>Save</Button>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <Button variant={confirming ? "danger" : "outline"} loading={busy} onBlur={() => setConfirming(false)} onClick={() => { if (!confirming) return setConfirming(true); setConfirming(false); void save({ action: "refills.run" }, "Reminders that were due have been sent"); }}>{confirming ? "Yes, send to customers now" : "Send due reminders now"}</Button>
          <p className="max-w-md text-xs text-ink-3">This normally runs by itself once a day. Nobody gets the same reminder twice.</p>
        </div>
      </Card>

      <Card className="p-4">
        <h2 className="font-bold">Channels</h2>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {(Object.keys(NEEDS) as (keyof typeof NEEDS)[]).map((k) => (
            <li key={k} className="flex items-start justify-between gap-3 rounded-lg border border-line p-3 text-sm">
              <span><b>{NEEDS[k][0]}</b><span className="block text-xs text-ink-3">{channels[k] ? "Connected" : NEEDS[k][1]}</span></span>
              <Badge tone={channels[k] ? "green" : "amber"}>{channels[k] ? "Ready" : "Not set up"}</Badge>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="p-4">
        <h2 className="font-bold">Customer discounts</h2>
        <p className="mt-0.5 text-xs text-ink-3">Applies to the items a customer has a reminder for. With a coupon, the customer gets the better of the two. You pay the discount, not the pharmacy.</p>
        <form className="my-3 flex gap-2">
          <Input name="q" defaultValue={q} placeholder="Find a customer by name, phone or email" className="max-w-sm" aria-label="Find a customer" />
          <Button variant="outline" className="h-11">Search</Button>
        </form>
        <Table head={["Customer", "Reminders on", "Orders", "Spent", "Discount"]} empty={!customers.length}>
          {customers.map((c) => (
            <tr key={`${c.id}-${c.discountPct}`}>
              <Td><b>{c.name ?? "No name"}</b><span className="block text-xs text-ink-3">{c.phone ?? c.email}</span></Td>
              <Td>{c.reminders}</Td>
              <Td>{c.orders}</Td>
              <Td>{inr(c.spent)}</Td>
              <Td><Discount c={c} /></Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  );
}
