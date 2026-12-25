"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";

interface ImportSummary {
  total: number;
  imported: number;
  skipped: number;
  failed: number;
  errors: string[];
}

interface Option {
  id: number;
  name: string;
}

type CsvRow = Record<string, string>;

const BATCH_SIZE = 10;

/** RFC-4180 CSV parser supporting quoted fields, escaped quotes (""), multi-line values, and UTF-8 BOM. */
function parseCsv(text: string): CsvRow[] {
  const input = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && input[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  if (rows.length < 2) return [];

  const headers = rows[0]!.map((h) => h.trim().toLowerCase());
  return rows.slice(1).map((cols) => {
    const obj: CsvRow = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = (cols[idx] ?? "").trim();
    });
    return obj;
  });
}

export function ImportCsvCard({ categories, vendors }: { categories: Option[]; vendors: Option[] }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [categoryId, setCategoryId] = useState<string>("");
  const [addStock, setAddStock] = useState(true);
  const [defaultStock, setDefaultStock] = useState("50");
  const [vendorId, setVendorId] = useState<string>("");
  const [addStock, setAddStock] = useState(true);
  const [defaultStock, setDefaultStock] = useState("50");
  const [vendorId, setVendorId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setError(null);
    setSummary(null);
    setProgress("Reading CSV…");

    try {
      const text = await file.text();
      const rows = parseCsv(text);
      if (rows.length === 0) {
        setError("No valid data rows found in this CSV.");
        return;
      }

      const agg: ImportSummary = { total: 0, imported: 0, skipped: 0, failed: 0, errors: [] };
      for (let i = 0; i < rows.length; i += BATCH_SIZE) {
        const chunk = rows.slice(i, i + BATCH_SIZE);
        setProgress(`Importing ${Math.min(i + chunk.length, rows.length)} / ${rows.length}…`);
        const res = await fetch("/api/v1/admin/catalogue/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(categoryId ? { categoryId: Number(categoryId) } : {}),
            addStock,
            defaultStock: Math.max(1, Number(defaultStock) || 50),
            ...(vendorId ? { vendorId: Number(vendorId) } : {}),
            addStock,
            defaultStock: Math.max(1, Number(defaultStock) || 50),
            ...(vendorId ? { vendorId: Number(vendorId) } : {}),
            rows: chunk,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data?.error?.message ?? `Batch failed (HTTP ${res.status})`);
          setSummary(agg);
          return;
        }
        agg.total += data.total ?? chunk.length;
        agg.imported += data.imported ?? 0;
        agg.skipped += data.skipped ?? 0;
        agg.failed += data.failed ?? 0;
        if (Array.isArray(data.errors)) agg.errors.push(...data.errors);
      }

      setSummary(agg);
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      router.refresh();
    } catch {
      setError("Failed to read or upload CSV.");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  return (
    <Card className="p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-sm font-bold">Import products from CSV</h2>
          <p className="text-xs text-ink-3">
            Converts images to WebP, uploads to Backblaze B2, and upserts brands &amp; products in batches of {BATCH_SIZE}.
            Uses <code className="rounded bg-slate-100 px-1">category_id</code> from each CSV row if set, otherwise the dropdown below, otherwise <code className="rounded bg-slate-100 px-1">category</code>. Optional <code className="rounded bg-slate-100 px-1">stock</code> column overrides the default qty.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-ink-2">
            <label className="flex cursor-pointer items-center gap-1.5 font-medium">
              <input
                type="checkbox"
                checked={addStock}
                onChange={(e) => setAddStock(e.target.checked)}
                className="size-4 accent-brand-600"
              />
              Add stock to approved pharmacies (creates batch expiry +2 yrs)
            </label>
            {addStock && (
              <>
                <select
                  value={vendorId}
                  onChange={(e) => setVendorId(e.target.value)}
                  aria-label="Target pharmacy"
                  className="h-7 rounded-md border border-line bg-white px-2 text-xs"
                >
                  <option value="">All approved pharmacies</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      #{v.id} — {v.name}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-1.5">
                  Qty
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={defaultStock}
                    onChange={(e) => setDefaultStock(e.target.value)}
                    className="h-7 w-20 rounded-md border border-line bg-white px-2 text-xs"
                  />
                </label>
              </>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-ink-2">
            <label className="flex cursor-pointer items-center gap-1.5 font-medium">
              <input
                type="checkbox"
                checked={addStock}
                onChange={(e) => setAddStock(e.target.checked)}
                className="size-4 accent-brand-600"
              />
              Add stock to approved pharmacies (creates batch expiry +2 yrs)
            </label>
            {addStock && (
              <>
                <select
                  value={vendorId}
                  onChange={(e) => setVendorId(e.target.value)}
                  aria-label="Target pharmacy"
                  className="h-7 rounded-md border border-line bg-white px-2 text-xs"
                >
                  <option value="">All approved pharmacies</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      #{v.id} — {v.name}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-1.5">
                  Qty
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={defaultStock}
                    onChange={(e) => setDefaultStock(e.target.value)}
                    className="h-7 w-20 rounded-md border border-line bg-white px-2 text-xs"
                  />
                </label>
              </>
            )}
          </div>
        </div>
        <form onSubmit={onSubmit} className="flex flex-wrap items-center gap-2">
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            aria-label="Default category"
            className="h-9 rounded-lg border border-line bg-white px-2.5 text-xs"
          >
            <option value="">Auto from CSV (category_id / category)</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                #{c.id} — {c.name}
              </option>
            ))}
          </select>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="text-xs file:mr-2 file:rounded-lg file:border file:border-line file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium hover:file:bg-slate-50"
          />
          <Button type="submit" disabled={!file || busy}>
            <Upload className="h-4 w-4" />
            {busy ? progress ?? "Importing…" : "Import CSV"}
          </Button>
        </form>
      </div>

      {error && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {summary && (
        <div className="mt-3 space-y-2 rounded-lg border border-line bg-slate-50 p-3 text-xs">
          <div className="flex flex-wrap gap-2">
            <Badge>Total: {summary.total}</Badge>
            <Badge tone="green">Imported: {summary.imported}</Badge>
            {summary.skipped > 0 && <Badge tone="amber">Skipped: {summary.skipped}</Badge>}
            {summary.failed > 0 && <Badge tone="red">Failed: {summary.failed}</Badge>}
          </div>
          {summary.errors.length > 0 && (
            <ul className="max-h-36 list-disc space-y-0.5 overflow-y-auto pl-4 text-ink-3">
              {summary.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}
