"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Badge, Button, Card, Input, Textarea } from "@/components/ui";
import { inr } from "@/lib/utils";
import { useCallback, useEffect, useState } from "react";

interface Row { productId: number; name: string; packSize: string; mrp: string; rx: boolean; invId: number | null; price: string | null; stock: number | null; reserved: number | null; nextExpiry: string | null }

function RowEditor({ r, onSaved }: { r: Row; onSaved: () => void }) {
  const toast = useToast();
  const [price, setPrice] = useState(r.price ?? r.mrp);
  const [stock, setStock] = useState(String(r.stock ?? 0));
  const [batch, setBatch] = useState("");
  const [expiry, setExpiry] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <tr className="text-sm">
      <td className="px-3 py-2"><div className="font-medium">{r.name} {r.rx && <Badge tone="amber">Rx</Badge>}</div><div className="text-xs text-ink-3">{r.packSize} · MRP {inr(r.mrp)}{r.nextExpiry ? ` · next expiry ${r.nextExpiry}` : ""}{r.reserved ? ` · ${r.reserved} reserved` : ""}</div></td>
      <td className="px-2 py-2"><Input className="h-9 w-24" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" aria-label="Price" /></td>
      <td className="px-2 py-2"><Input className="h-9 w-20" value={stock} onChange={(e) => setStock(e.target.value.replace(/\D/g, ""))} inputMode="numeric" aria-label="Stock" /></td>
      <td className="px-2 py-2"><Input className="h-9 w-24" value={batch} onChange={(e) => setBatch(e.target.value)} placeholder="Batch" aria-label="Batch number" /></td>
      <td className="px-2 py-2"><Input className="h-9 w-36" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} aria-label="Expiry" /></td>
      <td className="px-2 py-2">
        <Button size="sm" loading={busy} onClick={async () => {
          setBusy(true);
          try {
            await api("/api/v1/vendor/inventory", { method: "PUT", body: { productId: r.productId, price: Number(price), stock: Number(stock), batchNo: batch || undefined, expiry: expiry || undefined } });
            toast("Saved");
            onSaved();
          } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
        }}>Save</Button>
      </td>
    </tr>
  );
}

export function InventoryManager() {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [csv, setCsv] = useState("slug,price,stock,batch_no,expiry\n");
  const [pct, setPct] = useState("10");
  const load = useCallback(() => api<{ items: Row[] }>(`/api/v1/vendor/inventory?q=${encodeURIComponent(q)}`).then((r) => setRows(r.items)).catch(() => {}), [q]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Inventory</h1>
      <div className="grid gap-3 md:grid-cols-2">
        <Card className="space-y-2 p-4">
          <h2 className="text-sm font-bold">Import CSV / Excel</h2>
          <p className="text-xs text-ink-3">Save your Excel sheet as CSV with columns <code>slug,price,stock,batch_no,expiry</code> (expiry as YYYY-MM-DD). Each line is validated; expired batches are rejected.</p>
          <input type="file" accept=".csv,text/csv" className="text-xs" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsv(await f.text()); }} />
          <Textarea value={csv} onChange={(e) => setCsv(e.target.value)} className="font-mono text-xs" />
          <Button size="sm" onClick={async () => { try { const r = await api<{ imported: number; errors: string[] }>("/api/v1/vendor/inventory/import", { body: { csv } }); toast(`Imported ${r.imported} rows${r.errors.length ? `, ${r.errors.length} errors: ${r.errors[0]}` : ""}`, r.errors.length ? "err" : "ok"); void load(); } catch (err) { toast((err as Error).message, "err"); } }}>Import</Button>
        </Card>
        <Card className="space-y-2 p-4">
          <h2 className="text-sm font-bold">Bulk price update</h2>
          <p className="text-xs text-ink-3">Set every selling price to MRP minus a flat discount.</p>
          <div className="flex gap-2"><Input className="w-24" value={pct} onChange={(e) => setPct(e.target.value)} inputMode="decimal" /><span className="self-center text-sm">% off MRP</span></div>
          <Button size="sm" variant="secondary" onClick={async () => { try { await api("/api/v1/vendor/inventory/bulk-price", { body: { discountPct: Number(pct) } }); toast("Prices updated"); void load(); } catch (err) { toast((err as Error).message, "err"); } }}>Apply to all</Button>
        </Card>
      </div>
      <Input placeholder="Search catalogue to add or update products" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="overflow-x-auto rounded-card border border-line bg-white">
        <table className="w-full min-w-[760px]">
          <thead className="bg-bg-2 text-left text-xs uppercase text-ink-3"><tr><th className="px-3 py-2">Product</th><th className="px-2">Price ₹</th><th className="px-2">Stock</th><th className="px-2">New batch</th><th className="px-2">Expiry</th><th /></tr></thead>
          <tbody className="divide-y divide-line">{rows.map((r) => <RowEditor key={`${r.productId}-${r.stock}-${r.price}`} r={r} onSaved={load} />)}</tbody>
        </table>
      </div>
    </div>
  );
}
