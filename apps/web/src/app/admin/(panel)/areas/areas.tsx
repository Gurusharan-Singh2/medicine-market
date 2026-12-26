"use client";
import { Map } from "@/components/client/map";
import { useAdminSave } from "@/components/portal/use-admin-save";
import { Badge, Button, Card } from "@/components/ui";
import { cn } from "@/lib/utils";
import { AlertTriangle, MapPin, Pencil, Plus, Search, Store, X } from "lucide-react";
import { useMemo, useState } from "react";
import { PinDialog } from "./pin-dialog";
import type { CityRow, Pin, ZoneRow } from "./types";
import { ZonesTab } from "./zones";

type Filter = "all" | "on" | "off" | "problem" | "nozone";
const problemText = (p: Pin) => (p.problem === "place" ? `Pin is in ${p.mapCity}` : p.problem === "city" ? "No city near" : "No pharmacy near");

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50", on ? "bg-brand-600" : "bg-[#c5cec9]")}>
      <span className={cn("absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform", on && "translate-x-5")} />
    </button>
  );
}

export const selectClass = "h-9 rounded-[10px] border border-line bg-white px-2.5 text-sm font-medium focus:border-brand-500 focus:outline-none";

export function Areas({ pins, cities, zones, globalMaxKm }: { pins: Pin[]; cities: CityRow[]; zones: ZoneRow[]; globalMaxKm: number }) {
  const { save, busy } = useAdminSave();
  const [tab, setTab] = useState<"pins" | "zones">("pins");
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [zone, setZone] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [focus, setFocus] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ edit?: Pin; at?: { lat: number; lng: number } } | null>(null);

  const fits: Record<Filter, (p: Pin) => boolean> = { all: () => true, on: (p) => p.active, off: (p) => !p.active, problem: (p) => !!p.problem, nozone: (p) => !p.zoneId };
  const tabs = ([["all", "All"], ["on", "Delivering"], ["off", "Switched off"], ["problem", "Needs attention"], ["nozone", "No zone"]] as const).map(([v, label]) => ({ v, label, n: pins.filter(fits[v]).length }));
  const words = q.trim().toLowerCase();
  const shown = pins.filter((p) => fits[filter](p) && (!zone || String(p.zoneId) === zone) && (!words || p.pincode.startsWith(words) || p.areaName.toLowerCase().includes(words) || p.city.toLowerCase().includes(words)));
  const selected = picked.filter((c) => pins.some((p) => p.pincode === c));
  const allShown = shown.length > 0 && shown.every((p) => selected.includes(p.pincode));
  const key = JSON.stringify(shown.map((p) => p.pincode));
  const dots = useMemo(
    () => shown.map((p) => ({ id: p.pincode, lat: p.lat, lng: p.lng, label: `${p.pincode} ${p.areaName}`, color: !p.active ? "#8b9690" : p.problem ? "#d97706" : "#168048", selected: p.pincode === focus })),
    [key, pins, focus], // eslint-disable-line react-hooks/exhaustive-deps -- `shown` is new on every render, `key` is not
  );

  const toggle = (code: string) => setPicked((s) => (s.includes(code) ? s.filter((x) => x !== code) : [...s, code]));
  const update = (pincodes: string[], change: { active?: boolean; zoneId?: number | null }, done: string) => save({ action: "pincode.update", pincodes, ...change }, done);
  async function bulk(change: { active?: boolean; zoneId?: number | null }, done: string) {
    if (await update(selected, change, done)) setPicked([]);
  }
  const zoneOptions = (cityId?: number) =>
    cities.filter((c) => !cityId || c.id === cityId).map((c) => {
      const list = zones.filter((z) => z.cityId === c.id);
      if (!list.length) return null;
      const options = list.map((z) => <option key={z.id} value={z.id}>{z.name}{z.active ? "" : " (off)"}</option>);
      return cities.length > 1 && !cityId ? <optgroup key={c.id} label={c.name}>{options}</optgroup> : options;
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Delivery areas</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-3">Customers can order only in PIN codes that are switched on and have a pharmacy in reach.</p>
        </div>
        <Button onClick={() => setDialog({})}><Plus className="size-4" /> Add PIN codes</Button>
      </div>
      <div className="flex gap-1 border-b border-line" role="tablist">
        {([["pins", `PIN codes (${pins.length})`], ["zones", `Zones & cities (${zones.length})`]] as const).map(([v, label]) => (
          <button key={v} role="tab" aria-selected={tab === v} onClick={() => setTab(v)} className={cn("-mb-px border-b-2 px-3 py-2 text-sm font-semibold", tab === v ? "border-brand-600 text-brand-700" : "border-transparent text-ink-3 hover:text-ink")}>{label}</button>
        ))}
      </div>

      {tab === "zones" ? (
        <ZonesTab cities={cities} zones={zones} pins={pins} globalMaxKm={globalMaxKm} />
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
          <Card className="min-w-0 overflow-hidden">
            <div className="space-y-3 border-b border-line p-3">
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
                {tabs.map((t) => (
                  <button key={t.v} aria-pressed={filter === t.v} onClick={() => setFilter(t.v)} className={cn("flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold", filter === t.v ? "bg-ink text-white" : t.v === "problem" && t.n ? "bg-warn-bg text-warn" : "bg-bg-2 text-ink-2 hover:bg-line")}>
                    {t.v === "problem" && t.n > 0 && <AlertTriangle className="size-3.5" aria-hidden />}{t.label} <span className="opacity-70">{t.n}</span>
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[10px] border border-line px-3 focus-within:border-brand-500">
                  <Search className="size-4 shrink-0 text-ink-3" aria-hidden />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search PIN code or area" aria-label="Search PIN code or area" className="min-w-0 flex-1 bg-transparent text-sm outline-none!" />
                  {q && <button onClick={() => setQ("")} aria-label="Clear search"><X className="size-4 text-ink-3" /></button>}
                </label>
                <select value={zone} onChange={(e) => setZone(e.target.value)} aria-label="Zone" className={cn(selectClass, "max-w-[42%]")}><option value="">All zones</option>{zoneOptions()}</select>
              </div>
            </div>

            {selected.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-b border-line bg-brand-50 px-3 py-2 text-sm">
                <b className="mr-1">{selected.length} chosen</b>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => bulk({ active: true }, `${selected.length} switched on`)}>Switch on</Button>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => bulk({ active: false }, `${selected.length} switched off`)}>Switch off</Button>
                <select value="" disabled={busy} aria-label="Move to zone" className={selectClass} onChange={(e) => { const v = e.target.value; if (v) void bulk({ zoneId: v === "none" ? null : Number(v) }, "Zone changed"); }}>
                  <option value="">Move to zone…</option>{zoneOptions()}<option value="none">No zone</option>
                </select>
                <button onClick={() => setPicked([])} className="ml-auto font-semibold text-ink-2 hover:text-ink">Clear</button>
              </div>
            )}

            {shown.length > 0 && (
              <label className="flex items-center gap-3 px-4 py-2 text-xs font-medium text-ink-3">
                <input type="checkbox" className="size-4 accent-brand-600" checked={allShown} onChange={() => setPicked(allShown ? selected.filter((c) => !shown.some((p) => p.pincode === c)) : [...new Set([...selected, ...shown.map((p) => p.pincode)])])} />
                Choose all {shown.length}
              </label>
            )}
            <ul className="divide-y divide-line border-t border-line xl:max-h-[62vh] xl:overflow-y-auto">
              {shown.map((p) => (
                <li key={p.pincode} onMouseEnter={() => setFocus(p.pincode)} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap", focus === p.pincode && "bg-bg-2/70")}>
                  <input type="checkbox" className="size-4 shrink-0 accent-brand-600" checked={selected.includes(p.pincode)} onChange={() => toggle(p.pincode)} aria-label={`Choose ${p.pincode}`} />
                  <div className={cn("min-w-0 flex-1 max-sm:min-w-[150px]", !p.active && "opacity-60")}>
                    <div className="font-bold tabular-nums tracking-wide">{p.pincode}</div>
                    <div className="truncate text-sm text-ink-2">{p.areaName}<span className="text-ink-3">, {p.city}</span></div>
                  </div>
                  {p.problem ? <Badge tone="amber"><AlertTriangle className="size-3" aria-hidden /> {problemText(p)}</Badge> : <Badge tone={p.pharmacies ? "green" : "gray"}><Store className="size-3" aria-hidden /> {p.pharmacies === 1 ? "1 pharmacy" : `${p.pharmacies} pharmacies`}</Badge>}
                  <div className="flex shrink-0 items-center gap-2 max-sm:w-full max-sm:pl-7">
                    <select value={p.zoneId ?? ""} disabled={busy} aria-label={`Zone of ${p.pincode}`} className={cn(selectClass, "w-[140px] max-sm:flex-1", !p.zoneId && "text-ink-3")} onChange={(e) => void update([p.pincode], { zoneId: e.target.value ? Number(e.target.value) : null }, `Zone of ${p.pincode} changed`)}>
                      <option value="">No zone</option>{zoneOptions(p.cityId)}
                    </select>
                    <button onClick={() => setDialog({ edit: p })} aria-label={`Edit ${p.pincode}`} className="grid size-9 place-items-center rounded-full text-ink-2 hover:bg-line"><Pencil className="size-4" /></button>
                    <Switch on={p.active} disabled={busy} label={`Delivery in ${p.pincode}`} onChange={(on) => void update([p.pincode], { active: on }, on ? `Delivery is on in ${p.pincode}` : `Delivery is off in ${p.pincode}`)} />
                  </div>
                </li>
              ))}
              {!shown.length && (
                <li className="flex flex-col items-center gap-3 px-6 py-12 text-center text-sm text-ink-3">
                  <MapPin className="size-7" aria-hidden />
                  {pins.length ? "No PIN code matches." : "No PIN codes yet. Add the ones you deliver to."}
                  {/^\d{6}$/.test(words) && !pins.some((p) => p.pincode === words) && <Button size="sm" onClick={() => setDialog({})}>Add {words}</Button>}
                </li>
              )}
            </ul>
          </Card>

          <Card className="overflow-hidden xl:sticky xl:top-6">
            <Map className="h-[320px] rounded-none! border-0! xl:h-[60vh]" points={dots} onSelect={setFocus} onPick={(at) => setDialog({ at })} />
            <div className="space-y-1.5 px-4 py-3 text-xs text-ink-3">
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {[["#168048", "Delivering"], ["#d97706", "Needs attention"], ["#8b9690", "Switched off"]].map(([c, l]) => <span key={l} className="flex items-center gap-1.5"><i className="size-2.5 rounded-full" style={{ background: c }} />{l}</span>)}
              </div>
              <p>Tap an empty place on the map to add its PIN code.</p>
            </div>
          </Card>
        </div>
      )}

      {dialog && <PinDialog edit={dialog.edit} at={dialog.at} initialCode={!dialog.edit && !dialog.at && /^\d{6}$/.test(words) ? words : undefined} pins={pins} cities={cities} zones={zones} onClose={() => setDialog(null)} />}
    </div>
  );
}
