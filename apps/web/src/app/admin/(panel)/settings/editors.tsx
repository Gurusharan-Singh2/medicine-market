"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { useAdminSave } from "@/components/portal/use-admin-save";
import { Button, Field, Input, Textarea } from "@/components/ui";
import type { AppSettings } from "@medical/core";
import { useRouter } from "next/navigation";
import { useState } from "react";

const A = "/api/v1/admin/actions";

export function SettingEditor({ k, label, value }: { k: string; label: string; value: Record<string, unknown> }) {
  const toast = useToast();
  const [text, setText] = useState(JSON.stringify(value, null, 2));
  return (
    <div className="space-y-2">
      <h2 className="text-sm font-bold">{label}</h2>
      <Textarea className="min-h-40 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
      <Button size="sm" onClick={async () => {
        try { await api(A, { body: { action: "setting.update", key: k, value: JSON.parse(text) } }); toast("Saved"); } catch (e) { toast(e instanceof SyntaxError ? "Invalid JSON" : (e as Error).message, "err"); }
      }}>Save</Button>
    </div>
  );
}

const SOCIAL = [["facebook", "Facebook", "https://www.facebook.com/yourpage"], ["instagram", "Instagram", "https://www.instagram.com/yourpage"], ["snapchat", "Snapchat", "https://www.snapchat.com/add/yourname"], ["linkedin", "LinkedIn", "https://www.linkedin.com/company/yourpage"]] as const;

/** Links behind the social media icons in the footer. */
export function SocialEditor({ value }: { value: AppSettings["social"] }) {
  const { save, busy } = useAdminSave();
  const [links, setLinks] = useState(value);
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void save({ action: "social.save", ...links }); }}>
      <div>
        <h2 className="font-bold">Social media links</h2>
        <p className="text-xs text-ink-3">Shown as icons at the bottom of the shop. Leave a link empty to hide its icon.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {SOCIAL.map(([k, name, example]) => (
          <Field key={k} label={name}><Input type="url" value={links[k]} placeholder={example} onChange={(e) => setLinks({ ...links, [k]: e.target.value })} /></Field>
        ))}
      </div>
      <Button size="sm" loading={busy} disabled={JSON.stringify(links) === JSON.stringify(value)}>Save</Button>
    </form>
  );
}

export function ZoneEditor({ kind, id, name, radius, max, active }: { kind: "city" | "zone"; id: number; name: string; radius: number | null; max: number | null; active: boolean }) {
  const toast = useToast();
  const router = useRouter();
  const [r, setR] = useState(String(radius ?? ""));
  const [m, setM] = useState(max === null ? "" : String(max));
  const [on, setOn] = useState(active);
  return (
    <div className={`flex flex-wrap items-center gap-2 border-b border-line py-2 text-sm ${kind === "zone" ? "pl-4" : "font-semibold"}`}>
      <span className="min-w-40 flex-1">{name}</span>
      {kind === "zone" && <label className="flex items-center gap-1 text-xs">Area radius <Input className="h-8 w-16" value={r} onChange={(e) => setR(e.target.value)} /></label>}
      <label className="flex items-center gap-1 text-xs">Max delivery km <Input className="h-8 w-16" value={m} onChange={(e) => setM(e.target.value)} placeholder="—" /></label>
      <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /> Active</label>
      <Button size="sm" variant="secondary" onClick={async () => {
        try {
          await api(A, { body: kind === "zone" ? { action: "zone.update", zoneId: id, radiusKm: Number(r), maxRadiusKm: m ? Number(m) : null, active: on } : { action: "city.update", cityId: id, maxRadiusKm: m ? Number(m) : null, active: on } });
          toast("Saved");
          router.refresh();
        } catch (e) { toast((e as Error).message, "err"); }
      }}>Save</Button>
    </div>
  );
}

interface PinRow { pincode: string; areaName: string; zone: string | null; active: boolean }
interface ZoneOpt { id: number; cityId: number; name: string; lat: number; lng: number }

/** Serviceable PIN codes: customers can set a location, save an address or check out only in active PIN codes. */
export function PincodeManager({ rows, zones, cityId }: { rows: PinRow[]; zones: ZoneOpt[]; cityId: number }) {
  const toast = useToast();
  const router = useRouter();
  const [f, setF] = useState({ pincode: "", areaName: "", zoneId: zones[0]?.id ?? 0, lat: String(zones[0]?.lat ?? ""), lng: String(zones[0]?.lng ?? "") });
  const call = async (body: Record<string, unknown>, ok: string) => {
    try {
      await api(A, { body });
      toast(ok);
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  };
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-ink-3"><tr><th className="py-1.5">PIN code</th><th>Area</th><th>Zone</th><th className="text-right">Delivery</th></tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.pincode}>
                <td className="py-2 font-mono">{r.pincode}</td>
                <td>{r.areaName}</td>
                <td className="text-ink-3">{r.zone ?? "—"}</td>
                <td className="text-right">
                  <button onClick={() => call({ action: "pincode.toggle", pincode: r.pincode, active: !r.active }, r.active ? `Delivery off for ${r.pincode}` : `Delivery on for ${r.pincode}`)} className={`rounded-full px-3 py-1 text-xs font-semibold ${r.active ? "bg-brand-50 text-brand-700" : "bg-danger-bg text-danger"}`}>
                    {r.active ? "Active" : "Disabled"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form
        className="flex flex-wrap items-end gap-2 border-t border-line pt-3 text-xs"
        onSubmit={(e) => {
          e.preventDefault();
          void call({ action: "pincode.upsert", pincode: f.pincode.trim(), areaName: f.areaName, cityId, zoneId: f.zoneId || null, lat: Number(f.lat), lng: Number(f.lng), active: true }, `PIN code ${f.pincode} added`);
        }}
      >
        <label className="space-y-1">PIN code<Input className="h-9 w-24" value={f.pincode} onChange={(e) => setF({ ...f, pincode: e.target.value.replace(/\D/g, "").slice(0, 6) })} inputMode="numeric" required /></label>
        <label className="space-y-1">Area name<Input className="h-9 w-36" value={f.areaName} onChange={(e) => setF({ ...f, areaName: e.target.value })} required /></label>
        <label className="space-y-1">Zone
          <select className="block h-9 rounded-[10px] border border-line px-2" value={f.zoneId} onChange={(e) => { const z = zones.find((x) => x.id === Number(e.target.value)); setF({ ...f, zoneId: Number(e.target.value), lat: z ? String(z.lat) : f.lat, lng: z ? String(z.lng) : f.lng }); }}>
            {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
            <option value={0}>No zone</option>
          </select>
        </label>
        <label className="space-y-1">Centre lat<Input className="h-9 w-24" value={f.lat} onChange={(e) => setF({ ...f, lat: e.target.value })} required /></label>
        <label className="space-y-1">Centre lng<Input className="h-9 w-24" value={f.lng} onChange={(e) => setF({ ...f, lng: e.target.value })} required /></label>
        <Button size="sm">Add / update</Button>
      </form>
    </div>
  );
}
