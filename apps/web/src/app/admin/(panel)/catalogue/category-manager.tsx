"use client";
import { ImageField } from "@/components/portal/image-field";
import { useAdminSave } from "@/components/portal/use-admin-save";
import { Button, Field, Input, Select } from "@/components/ui";
import { useState } from "react";

export interface CategoryRow {
  id?: number;
  name: string;
  slug: string;
  color: string;
  sortOrder: number;
  parentId: number | null;
  image: string;
  fallback: string | null;
  commission?: string | null;
}

const slugify = (x: string) => x.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 60);

export function CategoryManager({ rows, sectionId }: { rows: CategoryRow[]; sectionId: number }) {
  const { save, busy } = useAdminSave();
  const [edit, setEdit] = useState<CategoryRow | null>(null);
  const top = rows.filter((r) => !r.parentId);
  const hasChildren = !!edit?.id && rows.some((r) => r.parentId === edit.id);
  const blank: CategoryRow = { name: "", slug: "", color: "#e8f5ee", sortOrder: rows.length + 1, parentId: null, image: "", fallback: null };
  const nameOf = (id: number | null) => rows.find((r) => r.id === id)?.name;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-bold">Categories</h2>
          <p className="text-xs text-ink-3">The home page shows the first 11 main categories by position.</p>
        </div>
        <Button size="sm" onClick={() => setEdit(blank)}>Add category</Button>
      </div>
      {edit && (
        <form
          className="space-y-3 rounded-xl border border-brand-200 bg-brand-50/40 p-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const { fallback: _f, commission: _c, ...b } = edit;
            if (await save({ action: "category.save", sectionId, ...b }, "Category saved")) setEdit(null);
          }}
        >
          <h3 className="font-bold">{edit.id ? `Edit ${nameOf(edit.id)}` : "New category"}</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Name"><Input required maxLength={100} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value, ...(edit.id ? {} : { slug: slugify(e.target.value) }) })} /></Field>
            <Field label="Address" hint={edit.id ? "Cannot be changed" : undefined}><Input required disabled={!!edit.id} value={edit.slug} onChange={(e) => setEdit({ ...edit, slug: e.target.value })} /></Field>
            <Field label="Inside" hint={hasChildren ? "Has sub-categories, so it stays a main category" : undefined}>
              <Select disabled={hasChildren} value={edit.parentId ?? ""} onChange={(e) => setEdit({ ...edit, parentId: Number(e.target.value) || null })}><option value="">Main category</option>{top.filter((c) => c.id !== edit.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
            </Field>
            <Field label="Position"><Input type="number" min={0} value={edit.sortOrder} onChange={(e) => setEdit({ ...edit, sortOrder: Math.max(0, Number(e.target.value) || 0) })} /></Field>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <ImageField value={edit.image} fallback={edit.fallback} onChange={(image) => setEdit({ ...edit, image })} hint="Transparent PNG or WEBP, about 400 × 400" />
            <label className="flex items-center gap-2 text-[13px] font-medium text-ink-2"><input type="color" value={edit.color} onChange={(e) => setEdit({ ...edit, color: e.target.value })} className="h-9 w-12 cursor-pointer rounded border border-line bg-white" /> Background colour</label>
          </div>
          <div className="flex gap-2"><Button loading={busy}>Save category</Button><Button type="button" variant="ghost" onClick={() => setEdit(null)}>Cancel</Button></div>
        </form>
      )}
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((c) => (
          <li key={c.id} className="flex min-w-0 items-center gap-3 rounded-lg border border-line px-2.5 py-2 text-sm">
            {/* eslint-disable-next-line @next/next/no-img-element -- preview */}
            <span className="grid size-11 shrink-0 place-items-center rounded-lg" style={{ background: c.color }}>{(c.image || c.fallback) && <img src={c.image || c.fallback!} alt="" className="size-10 object-contain" />}</span>
            <span className="min-w-0 flex-1"><b className="block truncate font-semibold"><span className="mr-1.5 font-mono text-xs font-normal text-ink-3">#{c.id}</span>{c.name}</b><span className="block truncate text-xs text-ink-3">{c.parentId ? `In ${nameOf(c.parentId)}` : `Position ${c.sortOrder}`} · {c.commission ? `${c.commission}% commission` : "default commission"}</span></span>
            <Button size="sm" variant="outline" onClick={() => setEdit(c)}>Edit</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
