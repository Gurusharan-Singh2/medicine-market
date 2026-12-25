"use client";
import { ImageField } from "@/components/portal/image-field";
import { useAdminSave } from "@/components/portal/use-admin-save";
import { Badge, Button, Field, Input, Select } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { StorefrontSettings, StoreTheme, ThemeTile } from "@medical/core";
import { useState } from "react";

export interface CategoryOption {
  slug: string;
  name: string;
  image: string | null;
}

const COLORS: [keyof StoreTheme["colors"], string][] = [["from", "Background top"], ["to", "Background bottom"], ["card", "Banner"], ["accent", "Highlight"]];
const catHref = (slug: string) => `/medicines/category/${slug}`;

export function ThemeManager({ initial, liveId, today, categories }: { initial: StorefrontSettings; liveId: string | null; today: string; categories: CategoryOption[] }) {
  const { save, busy } = useAdminSave();
  const [data, setData] = useState(initial);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const dirty = data !== initial && JSON.stringify(data) !== JSON.stringify(initial);
  const theme = data.themes.find((t) => t.id === editing);
  const patch = (id: string, p: Partial<StoreTheme>) => setData((d) => ({ ...d, themes: d.themes.map((t) => (t.id === id ? { ...t, ...p } : t)) }));

  function duplicate(t: StoreTheme) {
    let n = 2;
    while (data.themes.some((x) => x.id === `${t.id}-${n}`)) n++;
    const copy = { ...structuredClone(t), id: `${t.id}-${n}`, name: `${t.name} (copy)`, enabled: false };
    setData((d) => ({ ...d, themes: [...d.themes, copy] }));
    setEditing(copy.id);
  }
  function remove(id: string) {
    if (confirming !== id) return setConfirming(id);
    setData((d) => ({ mode: d.mode === id ? "auto" : d.mode, themes: d.themes.filter((t) => t.id !== id) }));
    setConfirming(null);
    if (editing === id) setEditing(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-bold">Festival themes</h2>
          <p className="text-xs text-ink-3">A theme colours the phone header and adds a festival block to the top of the home page.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Show on the site" className="w-60">
            <Select value={data.mode} onChange={(e) => setData({ ...data, mode: e.target.value })}>
              <option value="auto">Automatic, by date</option>
              <option value="off">No theme</option>
              {data.themes.map((t) => <option key={t.id} value={t.id}>Always {t.name}</option>)}
            </Select>
          </Field>
          <Button loading={busy} disabled={!dirty} onClick={() => void save({ action: "storefront.save", ...data }, "Themes saved")}>Save themes</Button>
        </div>
      </div>
      {dirty && <p className="text-sm font-medium text-warn">You have unsaved changes.</p>}

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {data.themes.map((t) => (
          <li key={t.id} className={cn("overflow-hidden rounded-xl border", editing === t.id ? "border-brand-500" : "border-line")}>
            <div className="relative flex h-20 items-center justify-center" style={{ background: `linear-gradient(${t.colors.from}, ${t.colors.to})` }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- preview */}
              {t.art && <img src={t.art} alt="" className="absolute bottom-0 left-1 h-[90%]" />}
              <b className="ml-20 font-serif text-lg" style={{ color: t.colors.accent }}>{t.title}</b>
            </div>
            <div className="space-y-2 p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <b>{t.name}</b>
                {t.id === liveId ? <Badge tone="green">Live now</Badge> : t.enabled && t.endsOn < today ? <Badge>Ended</Badge> : t.enabled ? <Badge tone="blue">Scheduled</Badge> : <Badge>Off</Badge>}
              </div>
              <div className="text-xs text-ink-3">{t.startsOn} to {t.endsOn}</div>
              <div className="flex flex-wrap gap-1">
                <Button size="sm" variant="secondary" onClick={() => setEditing(editing === t.id ? null : t.id)}>{editing === t.id ? "Close" : "Edit"}</Button>
                {initial.themes.some((x) => x.id === t.id) && (
                  <a href={`/api/v1/admin/theme-preview?theme=${t.id}`} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center rounded-[10px] border border-line px-3 text-sm font-semibold hover:bg-bg-2">Preview</a>
                )}
                <Button size="sm" variant="ghost" onClick={() => duplicate(t)}>Copy</Button>
                <Button size="sm" variant={confirming === t.id ? "danger" : "ghost"} onClick={() => remove(t.id)} onBlur={() => setConfirming(null)}>{confirming === t.id ? "Confirm delete" : "Delete"}</Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {theme && <ThemeForm key={theme.id} t={theme} categories={categories} onChange={(p) => patch(theme.id, p)} />}
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-brand-600" /> {label}</label>;
}

function ThemeForm({ t, categories, onChange }: { t: StoreTheme; categories: CategoryOption[]; onChange: (p: Partial<StoreTheme>) => void }) {
  const tile = (i: number, p: Partial<ThemeTile>) => onChange({ tiles: t.tiles.map((x, n) => (n === i ? { ...x, ...p } : x)) });
  const pick = (i: number, slug: string) => {
    const c = categories.find((x) => x.slug === slug);
    if (c) tile(i, { href: catHref(slug), title: c.name.replace(/^— /, "").slice(0, 30) });
  };
  return (
    <div className="space-y-5 rounded-xl border border-brand-200 bg-brand-50/40 p-4">
      <h3 className="font-bold">Edit: {t.name}</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Theme name"><Input value={t.name} maxLength={60} onChange={(e) => onChange({ name: e.target.value })} /></Field>
        <Field label="Starts on"><Input type="date" value={t.startsOn} onChange={(e) => onChange({ startsOn: e.target.value })} /></Field>
        <Field label="Ends on (included)"><Input type="date" value={t.endsOn} onChange={(e) => onChange({ endsOn: e.target.value })} /></Field>
        <div className="flex items-end pb-3"><Check label="Use on these dates" checked={t.enabled} onChange={(enabled) => onChange({ enabled })} /></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Big title"><Input value={t.title} maxLength={40} onChange={(e) => onChange({ title: e.target.value })} /></Field>
        <Field label="Line below the title"><Input value={t.subtitle} maxLength={90} onChange={(e) => onChange({ subtitle: e.target.value })} /></Field>
        <Field label="Button text (desktop)"><Input value={t.cta} maxLength={24} onChange={(e) => onChange({ cta: e.target.value })} /></Field>
        <Field label="Opens page"><Input value={t.href} onChange={(e) => onChange({ href: e.target.value })} /></Field>
      </div>
      <div className="flex flex-wrap items-center gap-5">
        {COLORS.map(([k, label]) => (
          <label key={k} className="flex items-center gap-2 text-[13px] font-medium text-ink-2">
            <input type="color" value={t.colors[k]} onChange={(e) => onChange({ colors: { ...t.colors, [k]: e.target.value } })} className="h-9 w-12 cursor-pointer rounded border border-line bg-white" /> {label}
          </label>
        ))}
        <ImageField label="Side decoration" hint="Transparent PNG or WEBP, about 560 × 400" value={t.art} onChange={(art) => onChange({ art })} />
      </div>
      <p className="text-xs text-ink-3">Text on the background is white, so choose dark colours for the two backgrounds and the banner, and a light highlight.</p>

      <div>
        <h4 className="mb-2 text-sm font-bold">Tiles (up to 5)</h4>
        <ul className="space-y-3">
          {t.tiles.map((x, i) => {
            const slug = categories.find((c) => x.href === catHref(c.slug))?.slug ?? "";
            return (
              <li key={i} className="grid items-end gap-3 rounded-lg border border-line bg-white p-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1.2fr_auto]">
                <Field label="Category"><Select value={slug} onChange={(e) => pick(i, e.target.value)}><option value="" disabled>Other page</option>{categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</Select></Field>
                <Field label="Title"><Input value={x.title} maxLength={30} onChange={(e) => tile(i, { title: e.target.value })} /></Field>
                <Field label="Tag"><Input value={x.tag} maxLength={24} placeholder="Automatic: best discount" onChange={(e) => tile(i, { tag: e.target.value })} /></Field>
                <ImageField value={x.image} fallback={categories.find((c) => c.slug === slug)?.image} onChange={(image) => tile(i, { image })} />
                <Button size="sm" variant="ghost" onClick={() => onChange({ tiles: t.tiles.filter((_, n) => n !== i) })}>Remove</Button>
              </li>
            );
          })}
        </ul>
        {t.tiles.length < 5 && categories[0] && <Button size="sm" variant="outline" className="mt-2" onClick={() => onChange({ tiles: [...t.tiles, { title: categories[0]!.name.slice(0, 30), href: catHref(categories[0]!.slug), image: "", tag: "" }] })}>Add tile</Button>}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2 rounded-lg border border-line bg-white p-3">
          <Check label="Strip above the phone header" checked={t.notice.enabled} onChange={(enabled) => onChange({ notice: { ...t.notice, enabled } })} />
          <Field label="Text" hint="Leave empty to show your free delivery amount from Settings"><Input value={t.notice.title} maxLength={60} onChange={(e) => onChange({ notice: { ...t.notice, title: e.target.value } })} /></Field>
          <Field label="Second line (optional)"><Input value={t.notice.text} maxLength={80} onChange={(e) => onChange({ notice: { ...t.notice, text: e.target.value } })} /></Field>
          <Check label="Show active coupons" checked={t.showCoupons} onChange={(showCoupons) => onChange({ showCoupons })} />
        </div>
        <div className="space-y-2 rounded-lg border border-line bg-white p-3">
          <Check label="Bottom strip" checked={t.promo.enabled} onChange={(enabled) => onChange({ promo: { ...t.promo, enabled } })} />
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Title"><Input value={t.promo.title} maxLength={50} onChange={(e) => onChange({ promo: { ...t.promo, title: e.target.value } })} /></Field>
            <Field label="Text"><Input value={t.promo.text} maxLength={90} onChange={(e) => onChange({ promo: { ...t.promo, text: e.target.value } })} /></Field>
            <Field label="Button"><Input value={t.promo.cta} maxLength={20} onChange={(e) => onChange({ promo: { ...t.promo, cta: e.target.value } })} /></Field>
            <Field label="Opens page"><Input value={t.promo.href} onChange={(e) => onChange({ promo: { ...t.promo, href: e.target.value } })} /></Field>
          </div>
          <ImageField value={t.promo.image} onChange={(image) => onChange({ promo: { ...t.promo, image } })} />
        </div>
      </div>
      <p className="text-sm text-ink-3">Use <b>Save themes</b> above to publish these changes.</p>
    </div>
  );
}
