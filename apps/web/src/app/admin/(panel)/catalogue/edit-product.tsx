"use client";
import { api } from "@/components/client/fetcher";
import { Sheet } from "@/components/client/sheet";
import { useToast } from "@/components/client/toast";
import { ImageField } from "@/components/portal/image-field";
import { Button, Field, Input, Select, Skeleton, Textarea } from "@/components/ui";
import { inr } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";

interface Form {
  name: string; categoryId: number; brand: string; manufacturer: string; composition: string; form: string; strength: string; packSize: string;
  mrp: string; gstPct: string; rxRequired: boolean; isDemo: boolean; description: string; storage: string; imageUrl: string;
}
interface Store { inventoryId: number; name: string; price: string; stock: number; reserved: number; batch: boolean }
interface Data { form: Form; slug: string; categories: { id: number; name: string; parentId: number | null }[]; forms: string[]; stores: Store[] }

const num = (v: string) => (v.trim() === "" ? undefined : Number(v));

/** "Edit" in a catalogue row: opens one product with everything customers see, and the price and stock of its stores. */
export function EditProduct({ id, name }: { id: number; name: string }) {
  const toast = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<Data | null>(null);
  const [f, setF] = useState<Form | null>(null);
  const [stores, setStores] = useState<{ inventoryId: number; price: string; stock: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const close = useCallback(() => setOpen(false), []);
  const url = `/api/v1/admin/catalogue/products/${id}`;

  async function start() {
    setOpen(true);
    setD(null);
    setF(null);
    setError("");
    try {
      const r = await api<Data>(url);
      setD(r);
      setF({ ...r.form, mrp: String(Number(r.form.mrp)), gstPct: String(Number(r.form.gstPct)) });
      setStores(r.stores.map((s) => ({ inventoryId: s.inventoryId, price: String(Number(s.price)), stock: String(s.stock) })));
    } catch (e) {
      toast((e as Error).message, "err");
      setOpen(false);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!f || !d) return;
    setBusy(true);
    setError("");
    try {
      const body = {
        ...f, mrp: num(f.mrp), gstPct: num(f.gstPct),
        stores: stores.map((s, i) => ({ inventoryId: s.inventoryId, price: num(s.price), ...(s.stock.trim() !== String(d.stores[i]!.stock) ? { stock: { from: d.stores[i]!.stock, to: num(s.stock) } } : {}) })),
      };
      const r = await api<{ listed: boolean }>(url, { method: "PUT", body });
      if (r.listed) toast("Product saved");
      else toast("Saved, but the product lists could not be updated. Press Sync MongoDB", "err");
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const set = (x: Partial<Form>) => setF((cur) => cur && { ...cur, ...x });
  const text = (k: "name" | "brand" | "manufacturer" | "composition" | "strength" | "packSize" | "storage", label: string, max: number, more?: { required?: boolean; hint?: string; className?: string; placeholder?: string }) => (
    <Field label={label} hint={more?.hint} className={more?.className}><Input required={more?.required} maxLength={max} placeholder={more?.placeholder} value={f![k]} onChange={(e) => set({ [k]: e.target.value })} /></Field>
  );
  const top = d?.categories.filter((c) => !c.parentId) ?? [];
  return (
    <>
      <Button size="sm" onClick={() => void start()} aria-label={`Edit ${name}`}>Edit</Button>
      <Sheet open={open} onClose={close} title="Edit product" wide>
        {!f || !d ? <Skeleton className="h-96" /> : (
          <form onSubmit={save} className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              {text("name", "Name", 180, { required: true, className: "sm:col-span-2" })}
              <Field label="Category">
                <Select value={f.categoryId} onChange={(e) => set({ categoryId: Number(e.target.value) })}>
                  {top.map((c) => [<option key={c.id} value={c.id}>{c.name}</option>, ...d.categories.filter((s) => s.parentId === c.id).map((s) => <option key={s.id} value={s.id}>{c.name} › {s.name}</option>)])}
                </Select>
              </Field>
              {text("packSize", "Pack size", 60, { required: true, placeholder: "10 tablets" })}
              <Field label="Form"><Select value={f.form} onChange={(e) => set({ form: e.target.value })}>{[...new Set([d.form.form, ...d.forms])].map((x) => <option key={x}>{x}</option>)}</Select></Field>
              {text("strength", "Strength", 60, { placeholder: "500 mg" })}
              {text("brand", "Brand", 100)}
              {text("manufacturer", "Manufacturer", 140)}
              {text("composition", "Composition", 160, { className: "sm:col-span-2" })}
            </div>
            <ImageField value={f.imageUrl} onChange={(imageUrl) => set({ imageUrl })} hint="White or transparent background, about 800 × 800" />

            <fieldset className="space-y-3 rounded-xl border border-line p-3 sm:p-4">
              <legend className="px-1 text-sm font-bold">Price and stock</legend>
              <div className="grid grid-cols-2 gap-3">
                <Field label="MRP (₹)" hint="Printed on the pack"><Input required type="number" min="0.01" step="0.01" inputMode="decimal" value={f.mrp} onChange={(e) => set({ mrp: e.target.value })} /></Field>
                <Field label="GST (%)"><Input required type="number" min="0" max="28" step="0.01" inputMode="decimal" value={f.gstPct} onChange={(e) => set({ gstPct: e.target.value })} /></Field>
              </div>
              {d.stores.length ? (
                <div className="space-y-2">
                  <p className="text-xs text-ink-3">Customers pay the price of the store that delivers, not the MRP.</p>
                  {d.stores.map((s, i) => {
                    const v = stores[i]!;
                    const edit = (x: Partial<typeof v>) => setStores((all) => all.map((o, k) => (k === i ? { ...o, ...x } : o)));
                    const above = Number(v.price) > Number(f.mrp);
                    return (
                      <div key={s.inventoryId} className="grid grid-cols-2 items-start gap-x-3 gap-y-2 rounded-lg bg-bg-2 p-3 sm:grid-cols-[1fr_130px_110px]">
                        <div className="col-span-2 min-w-0 text-sm sm:col-span-1 sm:pt-6"><b className="block truncate">{s.name}</b>
                          {s.reserved > 0 && <span className="block text-xs text-ink-3">{s.reserved} reserved for open orders</span>}
                          {!s.batch && <span className="block text-xs text-warn">Not on sale: no batch with a valid expiry date</span>}
                        </div>
                        <Field label="Price (₹)" error={above ? `More than the MRP of ${inr(f.mrp)}` : undefined}><Input required type="number" min="0.01" step="0.01" inputMode="decimal" aria-label={`Price at ${s.name}`} value={v.price} onChange={(e) => edit({ price: e.target.value })} /></Field>
                        <Field label="Stock"><Input required type="number" min="0" step="1" inputMode="numeric" aria-label={`Stock at ${s.name}`} value={v.stock} onChange={(e) => edit({ stock: e.target.value })} /></Field>
                      </div>
                    );
                  })}
                </div>
              ) : <p className="text-sm text-ink-3">No store sells this product yet, so customers can&apos;t order it.</p>}
            </fieldset>

            <Field label="Description"><Textarea rows={5} maxLength={8000} value={f.description} onChange={(e) => set({ description: e.target.value })} /></Field>
            {text("storage", "Storage", 255, { placeholder: "Store below 25 °C, away from sunlight" })}
            <div className="space-y-2 text-sm">
              <label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5 size-4 accent-brand-600" checked={f.rxRequired} onChange={(e) => set({ rxRequired: e.target.checked })} /><span>Needs a prescription</span></label>
              <label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5 size-4 accent-brand-600" checked={f.isDemo} onChange={(e) => set({ isDemo: e.target.checked })} /><span>Demo product <span className="text-ink-3">(its page says that the information is not real)</span></span></label>
            </div>
            <div className="sticky bottom-0 -mx-4 -mb-4 space-y-2 border-t border-line bg-white px-4 py-3 after:absolute after:inset-x-0 after:top-full after:h-8 after:bg-white">
              {error && <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>}
              <div className="flex gap-2"><Button loading={busy}>Save product</Button><Button type="button" variant="ghost" onClick={close}>Cancel</Button></div>
            </div>
          </form>
        )}
      </Sheet>
    </>
  );
}
