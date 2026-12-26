"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Badge, Button, Input, Textarea } from "@/components/ui";
import { cn, inr } from "@/lib/utils";
import { ChevronDown, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

interface Row { productId: number; name: string; packSize: string; mrp: string; rx: boolean; invId: number | null; price: string | null; stock: number | null; reserved: number | null; nextExpiry: string | null }

function RowEditor({ r, onSaved }: { r: Row; onSaved: () => void }) {
  const toast = useToast();
  const [price, setPrice] = useState(r.price ?? r.mrp);
  const [stock, setStock] = useState(String(r.stock ?? 0));
  const [batch, setBatch] = useState("");
  const [expiry, setExpiry] = useState("");
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const changed = price !== (r.price ?? r.mrp) || stock !== String(r.stock ?? 0) || !!batch || !!expiry || r.invId === null;
  async function save() {
    setBusy(true);
    try {
      await api("/api/v1/vendor/inventory", { method: "PUT", body: { productId: r.productId, price: Number(price), stock: Number(stock), batchNo: batch || undefined, expiry: expiry || undefined } });
      toast("Saved");
      onSaved();
    } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
  }
  const label = "text-xs font-medium text-ink-3";
  return (
    <li className="grid grid-cols-2 gap-x-3 gap-y-2.5 p-4 lg:grid-cols-[minmax(0,1fr)_110px_90px_120px_150px_84px] lg:items-center lg:py-3">
      <div className="col-span-2 lg:col-span-1">
        <div className="text-[15px] font-semibold">{r.name} {r.rx && <Badge tone="amber">Rx</Badge>}</div>
        <div className="text-sm text-ink-3">{r.packSize}, MRP {inr(r.mrp)}</div>
        {(r.nextExpiry || !!r.reserved) && <div className="text-sm text-ink-3">{[r.nextExpiry && `Next expiry ${r.nextExpiry}`, r.reserved && `${r.reserved} reserved`].filter(Boolean).join(", ")}</div>}
      </div>
      <label className={label}><span className="lg:sr-only">Price ₹</span><Input className="mt-1 text-base! lg:mt-0" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" /></label>
      <label className={label}><span className="lg:sr-only">Stock</span><Input className="mt-1 text-base! lg:mt-0" value={stock} onChange={(e) => setStock(e.target.value.replace(/\D/g, ""))} inputMode="numeric" /></label>
      <label className={cn(label, !more && "hidden lg:block")}><span className="lg:sr-only">New batch number</span><Input className="mt-1 lg:mt-0" value={batch} onChange={(e) => setBatch(e.target.value)} /></label>
      <label className={cn(label, !more && "hidden lg:block")}><span className="lg:sr-only">Expiry date</span><Input className="mt-1 lg:mt-0" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} /></label>
      <div className="col-span-2 flex items-center justify-between gap-3 lg:col-span-1">
        <button type="button" onClick={() => setMore(!more)} aria-expanded={more} className="h-10 text-sm font-semibold text-brand-700 lg:hidden">{more ? "Hide batch" : "Add a new batch"}</button>
        <Button className="min-w-24 lg:w-full lg:min-w-0" loading={busy} disabled={!changed} onClick={save}>Save</Button>
      </div>
    </li>
  );
}

const box = "group rounded-card border border-line bg-white";
const boxTitle = "flex cursor-pointer list-none items-center justify-between p-4 font-bold [&::-webkit-details-marker]:hidden";

export function InventoryManager() {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [csv, setCsv] = useState("slug,price,stock,batch_no,expiry\n");
  const [pct, setPct] = useState("10");
  const load = useCallback(() => api<{ items: Row[] }>(`/api/v1/vendor/inventory?q=${encodeURIComponent(q)}`).then((r) => setRows(r.items)).catch(() => {}), [q]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  const arrow = <ChevronDown className="size-5 text-ink-3 transition-transform group-open:rotate-180" aria-hidden />;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">Stock</h1>
      <label className="flex h-12 items-center gap-2.5 rounded-xl border border-line bg-white px-3.5 focus-within:border-brand-500">
        <Search className="size-5 shrink-0 text-ink-3" aria-hidden />
        <input placeholder="Search all medicines" aria-label="Search a medicine" value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1 bg-transparent text-base outline-none!" />
      </label>
      <div className="grid items-start gap-3 md:grid-cols-2">
        <details className={box}>
          <summary className={boxTitle}>Import from Excel {arrow}</summary>
          <div className="space-y-3 px-4 pb-4">
          <p className="text-sm text-ink-3">Save your Excel sheet as CSV with these columns: <code className="break-words">slug, price, stock, batch_no, expiry</code>. Write the expiry as 2027-12-31.</p>
          <input type="file" accept=".csv,text/csv" className="block w-full text-sm file:mr-3 file:h-10 file:rounded-[10px] file:border-0 file:bg-brand-50 file:px-4 file:font-semibold file:text-brand-700" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsv(await f.text()); }} />
          <Textarea value={csv} onChange={(e) => setCsv(e.target.value)} className="font-mono text-xs" />
          <Button onClick={async () => { try { const r = await api<{ imported: number; errors: string[] }>("/api/v1/vendor/inventory/import", { body: { csv } }); toast(`Imported ${r.imported} rows${r.errors.length ? `, ${r.errors.length} errors: ${r.errors[0]}` : ""}`, r.errors.length ? "err" : "ok"); void load(); } catch (err) { toast((err as Error).message, "err"); } }}>Import</Button>
          </div>
        </details>
        <details className={box}>
          <summary className={boxTitle}>Change all prices {arrow}</summary>
          <div className="space-y-3 px-4 pb-4">
          <p className="text-sm text-ink-3">Every price becomes the MRP minus this discount.</p>
          <div className="flex gap-2"><Input className="w-24" value={pct} onChange={(e) => setPct(e.target.value)} inputMode="decimal" /><span className="self-center text-sm">% off MRP</span></div>
          <Button variant="secondary" onClick={async () => { try { await api("/api/v1/vendor/inventory/bulk-price", { body: { discountPct: Number(pct) } }); toast("Prices updated"); void load(); } catch (err) { toast((err as Error).message, "err"); } }}>Apply to all</Button>
          </div>
        </details>
      </div>
      <div className="rounded-card border border-line bg-white">
        <div className="hidden grid-cols-[minmax(0,1fr)_110px_90px_120px_150px_84px] gap-x-3 border-b border-line bg-bg-2 px-4 py-2 text-xs font-semibold text-ink-3 lg:grid"><span>Medicine</span><span>Price ₹</span><span>Stock</span><span>New batch</span><span>Expiry</span><span /></div>
        <ul className="divide-y divide-line">{rows.map((r) => <RowEditor key={`${r.productId}-${r.stock}-${r.price}`} r={r} onSaved={load} />)}</ul>
        {!rows.length && <p className="p-6 text-center text-sm text-ink-3">{q ? "No medicine found." : "Loading…"}</p>}
      </div>
    </div>
  );
}
