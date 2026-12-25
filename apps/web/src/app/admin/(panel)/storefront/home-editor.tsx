"use client";
import { ImageField } from "@/components/portal/image-field";
import { useAdminSave } from "@/components/portal/use-admin-save";
import { Button, Field, Input, Select } from "@/components/ui";
import type { HomeSection, HomeSectionType, HomeService, HomeSettings, Tone } from "@medical/core";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";
import type { CategoryOption } from "./themes";

const TYPE: Record<HomeSectionType, string> = {
  slider: "Main banner slider", services: "Service cards", categories: "Shop by category", topSelling: "Top selling products", products: "Products from a category", deals: "Biggest discounts", reorder: "Buy again (logged in)",
  frequent: "Popular products", trust: "Trust points", labTests: "Popular lab tests", packages: "Health packages", doctors: "Doctors", articles: "Wellness articles", recent: "Recently viewed", feed: "Product feed (always last)",
};
const NO_TITLE: HomeSectionType[] = ["slider", "services", "trust", "recent"];

export function HomeEditor({ initial, categories }: { initial: HomeSettings; categories: CategoryOption[] }) {
  const { save, busy } = useAdminSave();
  const [d, setD] = useState(initial);
  const [add, setAdd] = useState(categories[0]?.slug ?? "");
  const dirty = JSON.stringify(d) !== JSON.stringify(initial);
  const set = (i: number, p: Partial<HomeSection>) => setD({ ...d, sections: d.sections.map((s, n) => (n === i ? { ...s, ...p } : s)) });
  const service = (i: number, p: Partial<HomeService>) => setD({ ...d, services: d.services.map((s, n) => (n === i ? { ...s, ...p } : s)) });
  function move(i: number, by: number) {
    const sections = [...d.sections];
    const [s] = sections.splice(i, 1);
    sections.splice(i + by, 0, s!);
    setD({ ...d, sections });
  }
  function addProducts() {
    const c = categories.find((x) => x.slug === add);
    if (!c) return;
    let id = `products-${c.slug}`.slice(0, 55);
    for (let n = 2; d.sections.some((s) => s.id === id); n++) id = `products-${c.slug}`.slice(0, 55) + `-${n}`;
    setD({ ...d, sections: [...d.sections.slice(0, -1), { id, type: "products", title: c.name.replace(/^— /, "").slice(0, 60), sub: "", category: c.slug, limit: 12, enabled: true }, d.sections.at(-1)!] });
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-bold">Home page sections</h2>
          <p className="text-xs text-ink-3">Change the order, titles and how many items show. Unticked sections are hidden.</p>
        </div>
        <Button loading={busy} disabled={!dirty} onClick={() => void save({ action: "home.save", ...d }, "Home page saved")}>Save home page</Button>
      </div>
      {dirty && <p className="text-sm font-medium text-warn">You have unsaved changes.</p>}
      <ol className="divide-y divide-line rounded-xl border border-line">
        {d.sections.map((s, i) => (
          <li key={s.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
            <input type="checkbox" checked={s.enabled} onChange={(e) => set(i, { enabled: e.target.checked })} aria-label={`Show ${TYPE[s.type]}`} className="size-4 accent-brand-600" />
            <span className="w-44 font-medium">{TYPE[s.type]}{s.category && <span className="block text-xs font-normal text-ink-3">{s.category}</span>}</span>
            {NO_TITLE.includes(s.type) ? <span className="flex-1 text-xs text-ink-3">No title</span> : (
              <>
                <Input className="h-9 min-w-40 flex-1" value={s.title} maxLength={60} placeholder="Title" aria-label="Title" onChange={(e) => set(i, { title: e.target.value })} />
                <Input className="h-9 min-w-40 flex-1" value={s.sub} maxLength={100} placeholder="Small text (optional)" aria-label="Small text" onChange={(e) => set(i, { sub: e.target.value })} />
                {s.type !== "feed" && <Input className="h-9 w-16" type="number" min={1} max={24} value={s.limit} aria-label="Number of items" onChange={(e) => set(i, { limit: Math.min(24, Math.max(1, Number(e.target.value) || 1)) })} />}
              </>
            )}
            <Button size="sm" variant="ghost" disabled={i === 0 || s.type === "feed"} onClick={() => move(i, -1)}><ArrowUp className="size-4" aria-label="Move up" /></Button>
            <Button size="sm" variant="ghost" disabled={i >= d.sections.length - 2} onClick={() => move(i, 1)}><ArrowDown className="size-4" aria-label="Move down" /></Button>
            {s.type === "products" && <Button size="sm" variant="ghost" onClick={() => setD({ ...d, sections: d.sections.filter((_, n) => n !== i) })}>Remove</Button>}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Add a product row" className="w-60"><Select value={add} onChange={(e) => setAdd(e.target.value)}>{categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</Select></Field>
        <Button variant="outline" className="h-11" onClick={addProducts}>Add</Button>
      </div>

      <h3 className="pt-2 text-sm font-bold">Service cards</h3>
      <ul className="grid gap-3 lg:grid-cols-2">
        {d.services.map((s, i) => (
          <li key={i} className="space-y-2 rounded-xl border border-line p-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Name"><Input value={s.label} maxLength={20} onChange={(e) => service(i, { label: e.target.value })} /></Field>
              <Field label="Small text"><Input value={s.sub} maxLength={40} onChange={(e) => service(i, { sub: e.target.value })} /></Field>
              <Field label="Opens page"><Input value={s.href} onChange={(e) => service(i, { href: e.target.value })} /></Field>
              <Field label="Colour"><Select value={s.tone} onChange={(e) => service(i, { tone: e.target.value as Tone })}>{["green", "teal", "blue", "pink", "amber"].map((t) => <option key={t}>{t}</option>)}</Select></Field>
            </div>
            <div className="flex items-center justify-between gap-2">
              <ImageField value={s.image} onChange={(image) => service(i, { image })} />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.enabled} onChange={(e) => service(i, { enabled: e.target.checked })} className="size-4 accent-brand-600" /> Show</label>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
