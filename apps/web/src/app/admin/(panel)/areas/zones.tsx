"use client";
import { Map } from "@/components/client/map";
import { Sheet } from "@/components/client/sheet";
import { useAdminSave } from "@/components/portal/use-admin-save";
import { Badge, Button, Card, Field, Input } from "@/components/ui";
import { cn } from "@/lib/utils";
import { Pencil, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { selectClass, Switch } from "./areas";
import type { CityRow, Pin, ZoneRow } from "./types";

/** "" = no own limit; null = not a valid number. */
const km = (text: string, max: number) => (text.trim() === "" ? "" : Number(text) >= 0.5 && Number(text) <= max ? Number(text) : null);

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function ZonesTab({ cities, zones, pins, globalMaxKm }: { cities: CityRow[]; zones: ZoneRow[]; pins: Pin[]; globalMaxKm: number }) {
  const { save, busy } = useAdminSave();
  const [open, setOpen] = useState<{ zone?: ZoneRow; cityId: number } | null>(null);
  return (
    <div className="space-y-5">
      <p className="max-w-3xl text-sm text-ink-3">A zone is a circle on the map. It can have its own delivery distance, and its own payout rule for delivery partners. Which zone an order belongs to depends on where the customer is on the map. Pharmacies deliver at most {globalMaxKm} km, or less when the city, the zone or the pharmacy has a lower limit.</p>
      {cities.map((c) => {
        const list = zones.filter((z) => z.cityId === c.id);
        return (
          <section key={c.id} className="space-y-3">
            <Card className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <h2 className="text-lg font-bold">{c.name}</h2>
              <span className="text-sm text-ink-3">{count(pins.filter((p) => p.cityId === c.id).length, "PIN code")}, {count(list.length, "zone")}</span>
              <div className="ml-auto flex items-center gap-3 text-sm">
                <CityLimit key={c.maxRadiusKm} city={c} busy={busy} onSave={(maxRadiusKm) => save({ action: "city.update", cityId: c.id, maxRadiusKm, active: c.active }, `${c.name} saved`)} />
                <Switch on={c.active} disabled={busy} label={`Delivery in ${c.name}`} onChange={(active) => void save({ action: "city.update", cityId: c.id, maxRadiusKm: c.maxRadiusKm, active }, active ? `${c.name} is on` : `${c.name} is off`)} />
              </div>
            </Card>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((z) => {
                const own = pins.filter((p) => p.zoneId === z.id);
                return (
                  <Card key={z.id} className={cn("p-4", !z.active && "bg-bg-2/60")}>
                    <div className="flex items-start justify-between gap-2">
                      <div><h3 className="font-bold">{z.name}</h3><p className="text-xs text-ink-3">{z.radiusKm} km around the centre{z.maxRadiusKm ? `, delivers up to ${z.maxRadiusKm} km` : ""}</p></div>
                      <button onClick={() => setOpen({ zone: z, cityId: c.id })} aria-label={`Edit zone ${z.name}`} className="grid size-9 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-bg-2"><Pencil className="size-4" /></button>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {own.slice(0, 8).map((p) => <Badge key={p.pincode} tone={!p.active ? "gray" : p.problem ? "amber" : "green"} className="text-xs tabular-nums">{p.pincode}</Badge>)}
                      {own.length > 8 && <Badge>+{own.length - 8}</Badge>}
                      {!own.length && <span className="text-xs text-ink-3">No PIN codes in this zone yet</span>}
                    </div>
                    {!z.active && <p className="mt-2 text-xs font-medium text-warn">Off: its own distance and payout rule are not used. PIN codes stay on.</p>}
                  </Card>
                );
              })}
              <button onClick={() => setOpen({ cityId: c.id })} className="flex min-h-28 items-center justify-center gap-2 rounded-card border-2 border-dashed border-line text-sm font-semibold text-ink-2 hover:border-brand-500 hover:text-brand-700"><Plus className="size-4" /> Add zone in {c.name}</button>
            </div>
          </section>
        );
      })}
      {open && <ZoneDialog key={open.zone?.id ?? "new"} zone={open.zone} city={cities.find((c) => c.id === open.cityId)!} onClose={() => setOpen(null)} />}
    </div>
  );
}

function CityLimit({ city, busy, onSave }: { city: CityRow; busy: boolean; onSave: (km: number | null) => Promise<boolean> }) {
  const [text, setText] = useState(city.maxRadiusKm ? String(city.maxRadiusKm) : "");
  const value = km(text, 30);
  const changed = text.trim() !== (city.maxRadiusKm ? String(city.maxRadiusKm) : "");
  return (
    <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (value !== null) void onSave(value === "" ? null : value); }}>
      <label className="flex items-center gap-2 text-ink-2">Max delivery <input value={text} onChange={(e) => setText(e.target.value)} inputMode="decimal" placeholder="—" aria-invalid={value === null} className={cn(selectClass, "w-16", value === null && "border-danger")} /> km</label>
      {changed && <Button size="sm" disabled={busy || value === null}>Save</Button>}
    </form>
  );
}

function ZoneDialog({ zone, city, onClose }: { zone?: ZoneRow; city: CityRow; onClose: () => void }) {
  const { save, busy } = useAdminSave();
  const [f, setF] = useState({ name: zone?.name ?? "", lat: zone?.lat ?? city.lat, lng: zone?.lng ?? city.lng, radiusKm: zone?.radiusKm ?? 3, max: zone?.maxRadiusKm ? String(zone.maxRadiusKm) : "", active: zone?.active ?? true });
  const max = km(f.max, 20);
  const points = useMemo(() => [{ lat: f.lat, lng: f.lng, kind: "pin" as const }], [f.lat, f.lng]);
  const circles = useMemo(() => [{ lat: f.lat, lng: f.lng, km: f.radiusKm }], [f.lat, f.lng, f.radiusKm]);
  return (
    <Sheet open onClose={onClose} title={zone ? `Edit zone ${zone.name}` : `New zone in ${city.name}`} wide>
      <form className="grid gap-4 md:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); if (await save({ action: "zone.save", ...(zone ? { id: zone.id } : {}), cityId: city.id, name: f.name.trim(), lat: f.lat, lng: f.lng, radiusKm: f.radiusKm, maxRadiusKm: max === "" ? null : max, active: f.active }, zone ? "Zone saved" : "Zone added")) onClose(); }}>
        <div className="space-y-4">
          <Field label="Zone name"><Input autoFocus={!zone} value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <label className="block text-sm font-medium text-ink-2">Size: <b className="text-ink">{f.radiusKm} km</b> around the centre
            <input type="range" min={0.5} max={20} step={0.5} value={f.radiusKm} onChange={(e) => setF({ ...f, radiusKm: Number(e.target.value) })} className="mt-2 block w-full accent-brand-600" />
          </label>
          <Field label="Own delivery limit in km (optional)" error={max === null ? "Enter 0.5 to 20" : undefined}><Input value={f.max} inputMode="decimal" placeholder="Same as the city" onChange={(e) => setF({ ...f, max: e.target.value })} /></Field>
          <div className="flex items-center justify-between rounded-xl border border-line px-3 py-2.5 text-sm font-semibold">Use this zone <Switch on={f.active} label="Use this zone" onChange={(active) => setF({ ...f, active })} /></div>
        </div>
        <div>
          <Map className="h-64 md:h-[300px]" points={points} circles={circles} onPick={(p) => setF((x) => ({ ...x, ...p }))} />
          <p className="mt-1.5 text-xs text-ink-3">Tap or drag the pin to move the zone.</p>
        </div>
        <div className="flex justify-end border-t border-line pt-4 md:col-span-2"><Button className="min-w-36" loading={busy} disabled={f.name.trim().length < 2 || max === null}>{zone ? "Save" : "Add zone"}</Button></div>
      </form>
    </Sheet>
  );
}
