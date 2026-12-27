"use client";
import { Wheel } from "@/components/client/spin-card";
import { useAdminSave } from "@/components/portal/use-admin-save";
import { Button, Card, Field, Input, Select } from "@/components/ui";
import { giftName, giftRule, slices } from "@/lib/spin";
import { inr } from "@/lib/utils";
import type { AppSettings, SpinGift } from "@medical/core";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";

type Settings = AppSettings["spin"];

const KINDS = { cart: "Cart discount", coupon: "Coupon code", free_delivery: "Free delivery" } as const;

/** Number box; empty means null when that is allowed, else 0. */
function Num({ label, value, onChange, max, step, placeholder }: { label: string; value: number | null; onChange: (v: number | null) => void; max?: number; step?: number; placeholder?: string }) {
  return <Field label={label}><Input type="number" min={0} max={max} step={step ?? 1} placeholder={placeholder} value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} /></Field>;
}

export function SpinForm({ settings, maxDeliveryFee }: { settings: Settings; maxDeliveryFee: number }) {
  const { save, busy } = useAdminSave();
  const [s, setS] = useState(settings);
  const total = Math.round(s.gifts.reduce((n, g) => n + g.chance, 0) * 100) / 100;
  const set = (i: number, patch: Partial<SpinGift>) => setS({ ...s, gifts: s.gifts.map((g, k) => (k === i ? { ...g, ...patch } : g)) });
  const cost = (g: SpinGift) => (g.kind === "free_delivery" ? maxDeliveryFee : g.type === "flat" ? g.value : g.maxDiscount);
  const average = total ? s.gifts.reduce((n, g) => n + cost(g) * g.chance, 0) / total : 0;
  const { since: _since, ...body } = s;
  return (
    <>
      <Card className="space-y-4 p-4">
        <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={s.enabled} onChange={(e) => setS({ ...s, enabled: e.target.checked })} className="size-5 accent-brand-600" /> Show the wheel after an order</label>
        <p className="text-sm text-ink-3">Only orders placed after you switch it on get a spin. Gifts already won keep working when you switch it off.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Num label="Smallest order, ₹ (0 = every order)" value={s.minOrder} onChange={(v) => setS({ ...s, minOrder: v ?? 0 })} />
          <Num label="Gift is valid for, days" value={s.validDays} max={365} onChange={(v) => setS({ ...s, validDays: v ?? 0 })} />
          <Num label="Monthly budget, ₹" value={s.monthlyBudget} onChange={(v) => setS({ ...s, monthlyBudget: v ?? 0 })} />
        </div>
        <p className="text-sm text-ink-3">A gift can cost {inr(Math.round(average))} on average, so this budget is enough for about {average ? Math.floor(s.monthlyBudget / average).toLocaleString("en-IN") : 0} spins a month. When it is finished, orders get no spin until the next month.</p>
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_260px]">
        <Card className="p-4">
          <div className="flex items-center justify-between"><h2 className="font-bold">Gifts</h2><span className={total === 100 ? "text-sm text-ink-3" : "text-sm font-semibold text-danger"}>Chances: {total}% of 100%</span></div>
          <ul className="divide-y divide-line">
            {s.gifts.map((g, i) => (
              <li key={g.id} className="py-4">
                <div className="mb-3 flex items-center justify-between gap-2"><p><b>{giftName(g)}</b> <span className="text-sm text-ink-3">{giftRule(g)}</span></p><Button variant="ghost" size="sm" aria-label={`Delete ${giftName(g)}`} disabled={s.gifts.length <= 2} onClick={() => setS({ ...s, gifts: s.gifts.filter((_, k) => k !== i) })}><Trash2 className="size-4" /></Button></div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Field label="Type"><Select value={g.kind} onChange={(e) => set(i, { kind: e.target.value as SpinGift["kind"] })}>{Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
                  {g.kind !== "free_delivery" && (
                    <>
                      <Field label="Discount in"><Select value={g.type} onChange={(e) => set(i, { type: e.target.value as SpinGift["type"] })}><option value="flat">₹</option><option value="percent">%</option></Select></Field>
                      <Num label={g.type === "flat" ? "Amount, ₹" : "Percent"} value={g.value} step={g.type === "flat" ? 1 : 0.5} onChange={(v) => set(i, { value: v ?? 0 })} />
                      {g.type === "percent" && <Num label="Highest discount, ₹" value={g.maxDiscount} onChange={(v) => set(i, { maxDiscount: v ?? 0 })} />}
                    </>
                  )}
                  <Num label="Smallest order, ₹" value={g.minOrder} onChange={(v) => set(i, { minOrder: v ?? 0 })} />
                  <Num label="Chance, %" value={g.chance} max={100} step={0.5} onChange={(v) => set(i, { chance: v ?? 0 })} />
                  <Num label="Limit a month" placeholder="No limit" value={g.monthlyLimit} onChange={(v) => set(i, { monthlyLimit: v })} />
                </div>
              </li>
            ))}
          </ul>
          <Button variant="outline" size="sm" disabled={s.gifts.length >= 8} onClick={() => setS({ ...s, gifts: [...s.gifts, { id: `gift-${Date.now()}`, kind: "cart", type: "flat", value: 25, maxDiscount: 0, minOrder: 299, chance: 0, monthlyLimit: null }] })}><Plus className="size-4" /> Add a gift</Button>
        </Card>
        <Card className="space-y-4 p-4 lg:sticky lg:top-4">
          <Wheel gifts={slices(s.gifts.filter((g) => g.chance > 0))} className="mx-auto w-full max-w-[230px]" />
          <Button className="w-full" loading={busy} disabled={total !== 100 || JSON.stringify(s) === JSON.stringify(settings)} onClick={() => void save({ action: "spin.save", ...body })}>Save</Button>
          <p className="text-xs text-ink-3">Customers see the real chances under “Gifts and chances”.</p>
        </Card>
      </div>
    </>
  );
}
