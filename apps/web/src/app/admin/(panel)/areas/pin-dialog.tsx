"use client";
import { api } from "@/components/client/fetcher";
import { Map } from "@/components/client/map";
import { Sheet } from "@/components/client/sheet";
import { useAdminSave } from "@/components/portal/use-admin-save";
import { Button, Field, Input } from "@/components/ui";
import { cn } from "@/lib/utils";
import { AlertTriangle, Check, Loader2, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { selectClass, Switch } from "./areas";
import { kmBetween, otherCity, zoneAt, type CityRow, type Pin, type ZoneRow } from "./types";

interface Row {
  pincode: string;
  state: "finding" | "ready";
  areaName: string;
  names: string[];
  cityId: number | null;
  newCity?: { name: string; state: string };
  zoneId: number | null;
  lat: number | null;
  lng: number | null;
  active: boolean;
  /** Where the map opens while the place is not known. */
  near?: { lat: number; lng: number };
}
interface Found { areaName?: string; names: string[]; city?: string; state?: string; lat?: number; lng?: number; near?: { lat: number; lng: number } }
const LIMIT = 50;

/** Adds one or many PIN codes (typed, pasted, or tapped on the map), or edits one. Names, city, zone and place fill in by themselves. */
export function PinDialog({ edit, at, initialCode, pins, cities, zones, onClose }: { edit?: Pin; at?: { lat: number; lng: number }; initialCode?: string; pins: Pin[]; cities: CityRow[]; zones: ZoneRow[]; onClose: () => void }) {
  const { save, busy } = useAdminSave();
  const [text, setText] = useState(initialCode ?? "");
  const [rows, setRows] = useState<Row[]>(edit ? [{ pincode: edit.pincode, state: "ready", areaName: edit.areaName, names: [], cityId: edit.cityId, zoneId: edit.zoneId, lat: edit.lat, lng: edit.lng, active: edit.active }] : []);
  const [current, setCurrent] = useState<string | null>(edit?.pincode ?? null);
  const [note, setNote] = useState("");
  const [reading, setReading] = useState(!!at);
  const [sure, setSure] = useState(false);
  const alive = useRef(true);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const patch = (pincode: string, change: Partial<Row>) => setRows((all) => all.map((r) => (r.pincode === pincode ? { ...r, ...change } : r)));

  /** City and zone that belong to a place. A city we don't have yet is added together with the PIN code. */
  function placeOf(p: { lat: number; lng: number } | null, city?: string, state?: string): Pick<Row, "cityId" | "newCity" | "zoneId"> {
    const byName = city ? cities.find((c) => c.name.toLowerCase() === city.toLowerCase()) : undefined;
    const near = p ? cities.filter((c) => kmBetween(p, c) <= 30).sort((a, b) => kmBetween(p, a) - kmBetween(p, b))[0] : undefined;
    const known = byName ?? near;
    if (known) return { cityId: known.id, newCity: undefined, zoneId: p ? (zoneAt(p, known.id, zones)?.id ?? null) : null };
    return { cityId: null, newCity: city ? { name: city, state: state ?? "" } : undefined, zoneId: null };
  }

  function add(input: string, place?: { lat: number; lng: number }) {
    const codes = [...new Set(input.match(/\d{6}/g) ?? [])];
    if (!codes.length) return setNote("Type a 6-digit PIN code. You can paste many at once.");
    const have = codes.filter((c) => pins.some((p) => p.pincode === c));
    const fresh = codes.filter((c) => !have.includes(c) && !rows.some((r) => r.pincode === c)).slice(0, Math.max(0, LIMIT - rows.length));
    setNote([have.length ? `${have.join(", ")} ${have.length > 1 ? "are" : "is"} already in your list.` : "", codes.length - have.length > fresh.length && rows.length + fresh.length >= LIMIT ? `Only ${LIMIT} at a time.` : ""].filter(Boolean).join(" "));
    setText("");
    if (!fresh.length) return;
    setRows((all) => [...all, ...fresh.map((pincode): Row => ({ pincode, state: "finding", areaName: "", names: [], cityId: cities.length === 1 ? cities[0]!.id : null, zoneId: null, lat: place?.lat ?? null, lng: place?.lng ?? null, active: true }))]);
    setCurrent((c) => c ?? fresh[0]!);
    // One after the other: the free map service allows one question per second.
    for (const pincode of fresh)
      queue.current = queue.current.then(async () => {
        if (!alive.current) return;
        const found = await api<Found>(`/api/v1/admin/pincodes/${pincode}`).catch((): Found => ({ names: [] }));
        if (!alive.current) return;
        const spot = place ?? (found.lat !== undefined && found.lng !== undefined ? { lat: found.lat, lng: found.lng } : null);
        patch(pincode, { state: "ready", areaName: found.areaName ?? "", names: found.names, near: found.near, lat: spot?.lat ?? null, lng: spot?.lng ?? null, ...(spot || found.city ? placeOf(spot ?? found.near ?? null, found.city, found.state) : {}), ...(spot ? {} : { zoneId: null }) });
        if (fresh.length > 1) await new Promise((r) => setTimeout(r, 1000));
      });
  }

  useEffect(() => {
    alive.current = true;
    const t = setTimeout(async () => {
      if (initialCode) return add(initialCode);
      if (!at) return;
      const { pincode } = await api<{ pincode?: string }>("/api/v1/location/reverse", { body: at }).catch(() => ({ pincode: undefined }));
      if (!alive.current) return;
      setReading(false);
      if (pincode) add(pincode, at);
      else setNote("We couldn't find the PIN code of this place. Please type it.");
    }, 0);
    return () => { alive.current = false; clearTimeout(t); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const row = rows.find((r) => r.pincode === current) ?? null;
  const problem = (r: Row) => (r.state === "finding" ? "" : r.lat === null ? "Tap its place on the map" : r.areaName.trim().length < 2 ? "Enter an area name" : !r.cityId && !(r.newCity && r.newCity.name.trim().length > 1 && r.newCity.state.trim().length > 1) ? "Choose a city" : "");
  const wrongCity = (r: Row) => (r.lat !== null && r.lng !== null ? otherCity({ lat: r.lat, lng: r.lng }, r.cityId, cities) : null);
  const elsewhere = row ? wrongCity(row) : null;
  const ready = rows.length > 0 && rows.every((r) => r.state === "ready" && !problem(r));
  const points = useMemo(() => (row && row.lat !== null && row.lng !== null ? [{ lat: row.lat, lng: row.lng, kind: "pin" as const }] : []), [row?.lat, row?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit() {
    const body = rows.map((r) => ({ pincode: r.pincode, areaName: r.areaName.trim(), cityId: r.cityId, ...(r.cityId ? {} : { newCity: r.newCity }), zoneId: r.zoneId, lat: r.lat, lng: r.lng, active: r.active }));
    if (await save({ action: "pincode.save", rows: body }, edit ? "Saved" : rows.length > 1 ? `${rows.length} PIN codes added` : `${rows[0]!.pincode} added`)) onClose();
  }

  return (
    <Sheet open onClose={onClose} title={edit ? `Edit ${edit.pincode}` : "Add PIN codes"} wide>
      <div className="space-y-4">
        {!edit && (
          <form onSubmit={(e) => { e.preventDefault(); add(text); }}>
            <div className="flex gap-2">
              <Input autoFocus={!at} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type or paste PIN codes: 226001, 226010" aria-label="PIN codes" className="h-11" />
              <Button className="h-11 shrink-0" variant={rows.length ? "secondary" : undefined} disabled={!text.trim()}>Find</Button>
            </div>
            <p className={cn("mt-1.5 text-xs", note ? "font-medium text-warn" : "text-ink-3")} role="status">{reading ? "Reading the PIN code of this place…" : note || "Area, city, zone and map position fill in by themselves."}</p>
          </form>
        )}

        {rows.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="min-w-0 space-y-3">
              {!edit && rows.length > 1 && (
                <ul className="max-h-52 space-y-1 overflow-y-auto rounded-xl bg-bg-2 p-1.5">
                  {rows.map((r) => {
                    const bad = problem(r);
                    return (
                      <li key={r.pincode} className={cn("flex items-center rounded-lg", r.pincode === current && "bg-white shadow-sm")}>
                        <button type="button" onClick={() => setCurrent(r.pincode)} aria-pressed={r.pincode === current} className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left text-sm">
                          {r.state === "finding" ? <Loader2 className="size-4 shrink-0 animate-spin text-ink-3" aria-label="Finding" /> : bad || wrongCity(r) ? <AlertTriangle className="size-4 shrink-0 text-warn" aria-hidden /> : <Check className="size-4 shrink-0 text-brand-600" aria-hidden />}
                          <b className="tabular-nums">{r.pincode}</b>
                          <span className={cn("truncate", bad || wrongCity(r) ? "text-warn" : "text-ink-2")}>{r.state === "finding" ? "Finding…" : bad || (wrongCity(r) ? `Pin is in ${wrongCity(r)!.name}` : r.areaName)}</span>
                        </button>
                        <button type="button" onClick={() => { setRows(rows.filter((x) => x !== r)); if (r.pincode === current) setCurrent(rows.find((x) => x !== r)?.pincode ?? null); }} aria-label={`Remove ${r.pincode}`} className="grid size-8 place-items-center text-ink-3 hover:text-danger"><X className="size-4" /></button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {row && (row.state === "finding" ? (
                <p className="flex items-center gap-2 py-6 text-sm text-ink-3"><Loader2 className="size-4 animate-spin" aria-hidden /> Finding {row.pincode}…</p>
              ) : (
                <>
                  {rows.length === 1 && !edit && <div className="text-2xl font-extrabold tabular-nums tracking-wide">{row.pincode}</div>}
                  <Field label="Area name"><Input value={row.areaName} maxLength={120} onChange={(e) => patch(row.pincode, { areaName: e.target.value })} /></Field>
                  {row.names.length > 1 && (
                    <div className="flex flex-wrap gap-1.5" aria-label="Other names">
                      {row.names.filter((n) => n !== row.areaName).map((n) => <button key={n} type="button" onClick={() => patch(row.pincode, { areaName: n })} className="rounded-full border border-line px-2.5 py-1 text-xs font-medium text-ink-2 hover:border-brand-500">{n}</button>)}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="City">
                      <select className={cn(selectClass, "h-10 w-full")} value={row.cityId ?? "new"} onChange={(e) => { const cityId = e.target.value === "new" ? null : Number(e.target.value); patch(row.pincode, { cityId, newCity: cityId ? undefined : { name: "", state: "" }, zoneId: cityId && row.lat !== null && row.lng !== null ? (zoneAt({ lat: row.lat, lng: row.lng }, cityId, zones)?.id ?? null) : null }); }}>
                        {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        <option value="new">{row.newCity?.name ? `${row.newCity.name} (new)` : "New city…"}</option>
                      </select>
                    </Field>
                    <Field label="Zone">
                      <select className={cn(selectClass, "h-10 w-full")} value={row.zoneId ?? ""} onChange={(e) => patch(row.pincode, { zoneId: e.target.value ? Number(e.target.value) : null })}>
                        <option value="">No zone</option>
                        {zones.filter((z) => z.cityId === row.cityId).map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
                      </select>
                    </Field>
                  </div>
                  {!row.cityId && (
                    <div className="grid grid-cols-2 gap-3 rounded-xl bg-info-bg p-3">
                      <Field label="New city"><Input value={row.newCity?.name ?? ""} onChange={(e) => patch(row.pincode, { newCity: { name: e.target.value, state: row.newCity?.state ?? "" } })} /></Field>
                      <Field label="State"><Input value={row.newCity?.state ?? ""} onChange={(e) => patch(row.pincode, { newCity: { name: row.newCity?.name ?? "", state: e.target.value } })} /></Field>
                      <p className="col-span-2 text-xs text-info">This city is added too. Customers there can order once a pharmacy is approved nearby.</p>
                    </div>
                  )}
                  <div className="flex items-center justify-between rounded-xl border border-line px-3 py-2.5 text-sm font-semibold">Deliver here <Switch on={row.active} label={`Deliver in ${row.pincode}`} onChange={(active) => patch(row.pincode, { active })} /></div>
                </>
              ))}
            </div>
            <div>
              <Map
                key={points.length ? "placed" : `empty-${row?.pincode}-${row?.state}`}
                className="h-64 md:h-[330px]"
                points={points}
                center={row?.near ?? cities.find((c) => c.id === row?.cityId) ?? cities[0]}
                onPick={(p) => {
                  if (!row || row.state === "finding") return;
                  // The zone follows the pin, unless the admin has chosen another one.
                  const own = row.lat !== null && row.lng !== null && row.zoneId !== (zoneAt({ lat: row.lat, lng: row.lng }, row.cityId, zones)?.id ?? null);
                  patch(row.pincode, { ...p, ...(own ? {} : { zoneId: zoneAt(p, row.cityId, zones)?.id ?? null }) });
                }}
              />
              {elsewhere && <p role="status" className="mt-2 flex gap-2 rounded-xl bg-warn-bg px-3 py-2 text-xs font-medium text-warn"><AlertTriangle className="size-4 shrink-0" aria-hidden /> This pin is in {elsewhere.name}, not in {cities.find((c) => c.id === row?.cityId)?.name ?? row?.newCity?.name ?? "the chosen city"}. Move it to the right place, or choose {elsewhere.name}.</p>}
              <p className={cn("mt-1.5 text-xs", row && row.state === "ready" && row.lat === null ? "font-medium text-warn" : "text-ink-3")}>{row && row.state === "ready" && row.lat === null ? `Tap the place of ${row.pincode} on the map.` : "Drag the pin to the middle of the area. Pharmacies in reach are counted from here."}</p>
            </div>
          </div>
        )}

        {rows.length > 0 && (
          <div className="flex items-center gap-2 border-t border-line pt-4">
            {edit && (sure ? (
              <Button variant="danger" disabled={busy} onClick={async () => { if (await save({ action: "pincode.delete", pincode: edit.pincode }, `${edit.pincode} removed`)) onClose(); }}>Yes, remove {edit.pincode}</Button>
            ) : (
              <button type="button" onClick={() => setSure(true)} className="flex items-center gap-1.5 text-sm font-semibold text-danger"><Trash2 className="size-4" /> Remove</button>
            ))}
            <Button className="ml-auto min-w-36" loading={busy} disabled={!ready} onClick={submit}>{edit ? "Save" : rows.length > 1 ? `Add ${rows.length} PIN codes` : "Add PIN code"}</Button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
