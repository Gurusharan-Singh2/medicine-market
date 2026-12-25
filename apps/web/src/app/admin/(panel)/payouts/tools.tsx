"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Button, Field, Input, Select } from "@/components/ui";
import { inr } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PayoutBreakdown } from "@medical/core";

const A = "/api/v1/admin/actions";
const DEFAULT = { name: "Lucknow standard (demo)", basePay: 20, includedKm: 1, perKm: 7, orderValuePct: 1, orderValueCap: 15, minPayout: 25, maxPayout: 150, peakMultiplier: 1.2, peakHours: "08:00-10:30, 18:00-21:30", weekendBonus: 5, weatherBonus: 10, waitingFreeMins: 10, waitingPerMin: 1, cancellationComp: 15, returnComp: 20 };

export function PayoutTools({ rules, cities, zones }: { rules: { id: number; name: string }[]; cities: { id: number; name: string }[]; zones: { id: number; name: string }[] }) {
  const toast = useToast();
  const router = useRouter();
  const [r, setR] = useState<Record<string, string | number>>(DEFAULT);
  const [scope, setScope] = useState("city:" + (cities[0]?.id ?? ""));
  const [sim, setSim] = useState({ ruleId: "draft", pickupKm: 1.5, dropKm: 3.2, orderValue: 650, waitingMins: 12, at: "", badWeather: false, tip: 0 });
  const [out, setOut] = useState<PayoutBreakdown | null>(null);
  const num = (k: string) => Number(r[k]);
  const rule = () => {
    const [kind, id] = scope.split(":");
    return {
      name: String(r.name), cityId: kind === "city" ? Number(id) : null, zoneId: kind === "zone" ? Number(id) : null,
      basePay: num("basePay"), includedKm: num("includedKm"), perKm: num("perKm"), orderValuePct: num("orderValuePct"), orderValueCap: num("orderValueCap") || null, minPayout: num("minPayout"), maxPayout: num("maxPayout") || null,
      peakMultiplier: num("peakMultiplier"), peakHours: String(r.peakHours).split(",").map((s) => s.trim()).filter(Boolean).map((s) => { const [from, to] = s.split("-"); return { from: from!.trim(), to: to!.trim() }; }),
      weekendBonus: num("weekendBonus"), weatherBonus: num("weatherBonus"), waitingFreeMins: num("waitingFreeMins"), waitingPerMin: num("waitingPerMin"), cancellationComp: num("cancellationComp"), returnComp: num("returnComp"),
    };
  };
  const field = (k: string, label: string) => <Field key={k} label={label}><Input value={String(r[k])} onChange={(e) => setR({ ...r, [k]: e.target.value })} /></Field>;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-3">
        <h2 className="font-bold">Create new rule version</h2>
        <div className="grid grid-cols-2 gap-3">
          {field("name", "Name")}
          <Field label="Scope"><Select value={scope} onChange={(e) => setScope(e.target.value)}><option value="global:">Global</option>{cities.map((c) => <option key={c.id} value={`city:${c.id}`}>City: {c.name}</option>)}{zones.map((z) => <option key={z.id} value={`zone:${z.id}`}>Zone: {z.name}</option>)}</Select></Field>
          {field("basePay", "Base pay ₹")}{field("includedKm", "Included km")}{field("perKm", "Per extra km ₹")}{field("orderValuePct", "Order value incentive %")}{field("orderValueCap", "Order value cap ₹")}{field("minPayout", "Minimum payout ₹")}{field("maxPayout", "Maximum payout ₹")}{field("peakMultiplier", "Peak multiplier")}{field("peakHours", "Peak hours (HH:MM-HH:MM, …)")}{field("weekendBonus", "Weekend bonus ₹")}{field("weatherBonus", "Weather bonus ₹")}{field("waitingFreeMins", "Free waiting mins")}{field("waitingPerMin", "Waiting ₹/min")}{field("cancellationComp", "Cancellation comp ₹")}{field("returnComp", "Return comp ₹")}
        </div>
        <Button onClick={async () => { try { const x = await api<{ version: number }>(A, { body: { action: "payout.create", ...rule() } }); toast(`Rule v${x.version} is now active`); router.refresh(); } catch (e) { toast((e as Error).message, "err"); } }}>Save as new version</Button>
      </div>
      <div className="space-y-3">
        <h2 className="font-bold">Earnings calculator & simulator</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Rule" className="col-span-2"><Select value={sim.ruleId} onChange={(e) => setSim({ ...sim, ruleId: e.target.value })}><option value="draft">Draft (form on the left)</option>{rules.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
          <Field label="Pickup km"><Input value={sim.pickupKm} onChange={(e) => setSim({ ...sim, pickupKm: Number(e.target.value) })} /></Field>
          <Field label="Drop km"><Input value={sim.dropKm} onChange={(e) => setSim({ ...sim, dropKm: Number(e.target.value) })} /></Field>
          <Field label="Order value ₹"><Input value={sim.orderValue} onChange={(e) => setSim({ ...sim, orderValue: Number(e.target.value) })} /></Field>
          <Field label="Waiting mins"><Input value={sim.waitingMins} onChange={(e) => setSim({ ...sim, waitingMins: Number(e.target.value) })} /></Field>
          <Field label="Date & time (blank = now)"><Input type="datetime-local" value={sim.at} onChange={(e) => setSim({ ...sim, at: e.target.value })} /></Field>
          <Field label="Tip ₹"><Input value={sim.tip} onChange={(e) => setSim({ ...sim, tip: Number(e.target.value) })} /></Field>
          <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={sim.badWeather} onChange={(e) => setSim({ ...sim, badWeather: e.target.checked })} /> Bad weather</label>
        </div>
        <Button variant="secondary" onClick={async () => {
          try {
            const at = sim.at ? new Date(sim.at).toISOString() : undefined;
            const body = sim.ruleId === "draft" ? { action: "payout.simulate", ...rule(), ...sim, ruleId: undefined, at } : { action: "payout.simulate", ...sim, ruleId: Number(sim.ruleId), at };
            setOut(await api<PayoutBreakdown>(A, { body }));
          } catch (e) { toast((e as Error).message, "err"); }
        }}>Calculate</Button>
        {out && (
          <div className="rounded-xl border border-line p-3 text-sm">
            <ul className="space-y-1">{out.lines.map((l, i) => <li key={i} className="flex justify-between"><span>{l.label}</span><span>{inr(l.amount)}</span></li>)}</ul>
            <div className="mt-2 flex justify-between border-t border-line pt-2 font-bold"><span>Partner earnings{Number(out.tip) ? " + tip" : ""}</span><span>{inr(out.total)}</span></div>
            <p className="mt-1 text-xs text-ink-3">{out.totalKm} km total · {out.peakApplied ? `peak ×${out.multiplier}` : "off-peak"}{out.minimumApplied ? " · minimum applied" : ""}{out.maximumApplied ? " · cap applied" : ""}</p>
          </div>
        )}
      </div>
    </div>
  );
}
