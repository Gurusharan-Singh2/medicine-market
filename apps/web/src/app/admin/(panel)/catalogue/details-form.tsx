"use client";
import { api } from "@/components/client/fetcher";
import type { SectionTab } from "@/components/portal/sections";
import { Button, Card } from "@/components/ui";
import { downloadText, parseCsv } from "@/lib/csv";
import { Download, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

const BATCH = 50;

/** Download all items as a file, correct them in a spreadsheet, upload the file again. */
export function DetailsCard({ section }: { section: SectionTab }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ changed: number; same: number; errors: string[] } | null>(null);

  async function download() {
    setBusy("Making the file…");
    setError(null);
    try {
      const r = await api<{ csv: string }>(`/api/v1/admin/catalogue/details?section=${section.id}`);
      downloadText(`${section.name.toLowerCase()}-items-to-correct.csv`, r.csv);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setError(null);
    setDone(null);
    const sum = { changed: 0, same: 0, errors: [] as string[] };
    try {
      const rows = parseCsv(await file.text());
      if (!rows.length || !("id" in rows[0]!)) throw new Error("The column id is missing. Please use the file from the Download button, saved as CSV.");
      for (let i = 0; i < rows.length; i += BATCH) {
        setBusy(`Saving ${Math.min(i + BATCH, rows.length)} of ${rows.length}…`);
        const r = await api<{ changed: number; same: number; errors: { row: number; message: string }[] }>("/api/v1/admin/catalogue/details", { body: { rows: rows.slice(i, i + BATCH) } });
        sum.changed += r.changed;
        sum.same += r.same;
        sum.errors.push(...r.errors.map((x) => `Line ${i + x.row + 2}${rows[i + x.row]?.name ? ` (${rows[i + x.row]!.name!.slice(0, 40)})` : ""}: ${x.message}`));
      }
      setFile(null);
      if (input.current) input.current.value = "";
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if (sum.changed || sum.same || sum.errors.length) setDone(sum);
      setBusy(null);
      router.refresh();
    }
  }

  return (
    <Card className="p-4 sm:p-5">
      <h2 className="font-bold">Correct item details</h2>
      <p className="mt-0.5 max-w-3xl text-sm text-ink-3">Download all {section.name.toLowerCase()} items, correct them in Excel or Google Sheets, save as CSV and upload the file here. The column to_check says what is missing. Suggestions come only from the item names, so please check them, and let a pharmacist fill in rx_required.</p>
      <div className="mt-4 grid items-end gap-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
        <Button type="button" variant="outline" disabled={!!busy} onClick={() => void download()}><Download className="size-4" aria-hidden /> Download items</Button>
        <form onSubmit={upload} className="contents">
          <label className="block min-w-0 text-sm font-medium text-ink-2">Corrected file
            <input ref={input} type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="mt-1 block h-10 w-full rounded-[10px] border border-line bg-white pr-2 text-sm file:mr-3 file:h-full file:border-0 file:bg-bg-2 file:px-3 file:font-semibold" />
          </label>
          <Button disabled={!file || !!busy}><Upload className="size-4" aria-hidden /> {busy ?? "Upload corrections"}</Button>
        </form>
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg bg-danger-bg px-3 py-2 text-sm font-medium text-danger">{error}</p>}
      {done && (
        <div role="status" className="mt-3 space-y-2 text-sm">
          <p className="rounded-lg bg-brand-50 px-3 py-2 text-brand-700"><b>{done.changed} {done.changed === 1 ? "item" : "items"} corrected</b>{done.same > 0 && `, ${done.same} already right`}. If you use MongoDB, press Sync MongoDB now.</p>
          {done.errors.length > 0 && <div className="rounded-lg bg-danger-bg px-3 py-2 text-danger"><b>{done.errors.length} not saved</b><ul className="mt-1 max-h-48 list-disc space-y-1 overflow-y-auto pl-5">{done.errors.map((x) => <li key={x}>{x}</li>)}</ul></div>}
        </div>
      )}
    </Card>
  );
}
