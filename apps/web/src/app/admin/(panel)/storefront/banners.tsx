"use client";
import { ImageField } from "@/components/portal/image-field";
import { useAdminSave } from "@/components/portal/use-admin-save";
import { Badge, Button, Field, Input, Select } from "@/components/ui";
import { useState } from "react";

export interface BannerRow {
  id?: number;
  title: string;
  subtitle: string;
  cta: string;
  href: string;
  tone: string;
  sortOrder: number;
  active: boolean;
  image: string;
  fallback: string;
}

const TONES = [["green", "Green", "#eef8f2"], ["teal", "Teal", "#eaf6f6"], ["blue", "Blue", "#ecf3fc"], ["pink", "Pink", "#fdeff4"], ["amber", "Yellow", "#fff8e8"]] as const;

export function BannerManager({ rows }: { rows: BannerRow[] }) {
  const { save, busy } = useAdminSave();
  const [edit, setEdit] = useState<BannerRow | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const body = ({ fallback: _f, ...b }: BannerRow) => ({ action: "banner.upsert", ...b });
  const blank: BannerRow = { title: "", subtitle: "", cta: "Shop now", href: "/medicines", tone: "green", sortOrder: Math.max(0, ...rows.map((r) => r.sortOrder)) + 1, active: true, image: "", fallback: "/banners/medicines.svg" };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-bold">Main slider banners</h2>
          <p className="text-xs text-ink-3">Active coupons are added after these automatically.</p>
        </div>
        <Button size="sm" onClick={() => setEdit(blank)}>Add banner</Button>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((b) => (
          <li key={b.id} className="flex gap-3 rounded-xl border border-line p-3 text-sm" style={{ background: TONES.find(([k]) => k === b.tone)?.[2] }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- preview */}
            <img src={b.image || b.fallback} alt="" className={`h-16 w-24 shrink-0 rounded-lg ${b.image ? "object-cover" : "object-contain"}`} />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2"><b className="leading-tight">{b.title}</b>{b.active ? <Badge tone="green">Live</Badge> : <Badge>Hidden</Badge>}</div>
              <div className="truncate text-xs text-ink-3">{b.sortOrder}. {b.href}</div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                <Button size="sm" variant="outline" onClick={() => setEdit(b)}>Edit</Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void save(body({ ...b, active: !b.active }), b.active ? "Banner hidden" : "Banner is live")}>{b.active ? "Hide" : "Show"}</Button>
                <Button size="sm" variant={confirming === b.id ? "danger" : "ghost"} disabled={busy} onBlur={() => setConfirming(null)} onClick={() => (confirming === b.id ? void save({ action: "banner.delete", id: b.id }, "Banner deleted") : setConfirming(b.id!))}>{confirming === b.id ? "Confirm" : "Delete"}</Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {edit && (
        <form
          className="space-y-3 rounded-xl border border-brand-200 bg-brand-50/40 p-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await save(body(edit), "Banner saved")) setEdit(null);
          }}
        >
          <h3 className="font-bold">{edit.id ? "Edit banner" : "New banner"}</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Title"><Input required maxLength={120} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field>
            <Field label="Text"><Input maxLength={200} value={edit.subtitle} onChange={(e) => setEdit({ ...edit, subtitle: e.target.value })} /></Field>
            <Field label="Button"><Input maxLength={40} value={edit.cta} onChange={(e) => setEdit({ ...edit, cta: e.target.value })} /></Field>
            <Field label="Opens page"><Input required value={edit.href} onChange={(e) => setEdit({ ...edit, href: e.target.value })} /></Field>
            <Field label="Colour"><Select value={edit.tone} onChange={(e) => setEdit({ ...edit, tone: e.target.value })}>{TONES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
            <Field label="Position"><Input type="number" value={edit.sortOrder} onChange={(e) => setEdit({ ...edit, sortOrder: Number(e.target.value) || 0 })} /></Field>
          </div>
          <ImageField value={edit.image} fallback={edit.fallback} onChange={(image) => setEdit({ ...edit, image })} hint="Auto-converts to WebP at your chosen quality. For a full ready-made banner image (with its own text/button), enter “.” as Title to display it full-bleed with no overlay." />
          <div className="flex gap-2"><Button loading={busy}>Save banner</Button><Button type="button" variant="ghost" onClick={() => setEdit(null)}>Cancel</Button></div>
        </form>
      )}
    </div>
  );
}
