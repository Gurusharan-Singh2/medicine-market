"use client";
import { api } from "@/components/client/fetcher";
import { SectionSelect, type SectionTab } from "@/components/portal/sections";
import { Button, Card } from "@/components/ui";
import { downloadText, parseCsv, toCsv, type CsvRow } from "@/lib/csv";
import { Download, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

interface Added { name: string; email: string; phone: string; password: string; exact: boolean }
interface Answer { added: Added[]; errors: { row: number; message: string }[] }
const BATCH = 10;
const COLUMNS = ["business_name", "owner_name", "phone", "email", "address", "pincode", "lat", "lng", "gstin", "open_time", "close_time", "radius_km"];
const LICENCE = ["licence_no", "licence_valid_to", "pharmacist_name", "pharmacist_reg_no"];

/** Adds many stores of one section from a CSV file, and hands out their new logins once. */
export function StoreImportCard({ sections, current, medicine }: { sections: SectionTab[]; current: SectionTab; medicine: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ added: Added[]; errors: string[] } | null>(null);

  const sample = () => {
    const row = ["Example Store", "Ravi Kumar", "9876543210", "ravi@example.com", "12 Main Road, Hazratganj", "226001", "", "", "", "09:00", "21:00", "5"];
    downloadText(`stores-${current.name.toLowerCase()}-sample.csv`, toCsv([[...COLUMNS, ...(medicine ? LICENCE : [])], [...row, ...(medicine ? ["DL-12345", "31-12-2028", "Asha Verma", "UP-1234"] : [])]]));
  };
  const logins = (list: Added[]) => downloadText(`store-logins-${current.name.toLowerCase()}.csv`, toCsv([["store", "email", "phone", "password", "login page"], ...list.map((a) => [a.name, a.email, a.phone, a.password, `${location.origin}/vendor/login`])]));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setError(null);
    setDone(null);
    setProgress("Reading the file…");
    const sum = { added: [] as Added[], errors: [] as string[] };
    try {
      const rows: CsvRow[] = parseCsv(await file.text());
      if (!rows.length) throw new Error("There are no stores in this file. Save your Excel sheet as CSV, with the column names in the first line.");
      if (!("business_name" in rows[0]!)) throw new Error("The column business_name is missing. Please use the sample file.");
      for (let i = 0; i < rows.length; i += BATCH) {
        setProgress(`Adding ${Math.min(i + BATCH, rows.length)} of ${rows.length}…`);
        const r = await api<Answer>("/api/v1/admin/vendors/import", { body: { sectionId: current.id, rows: rows.slice(i, i + BATCH) } });
        sum.added.push(...r.added);
        sum.errors.push(...r.errors.map((x) => `Line ${i + x.row + 2}${rows[i + x.row]?.business_name ? ` (${rows[i + x.row]!.business_name})` : ""}: ${x.message}`));
      }
      setFile(null);
      if (input.current) input.current.value = "";
    } catch (e) {
      setError((e as Error).message);
    } finally {
      // Also after an error: the logins of stores that were added can't be shown again.
      if (sum.added.length || sum.errors.length) setDone(sum);
      setProgress(null);
      router.refresh();
    }
  }

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-bold">Upload stores</h2>
          <p className="mt-0.5 max-w-2xl text-sm text-ink-3">Every store in the file goes into the section you choose. New stores wait for your approval. {medicine ? "A pharmacy needs its drug licence in the file." : ""}</p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={sample}><Download className="size-4" aria-hidden /> Sample file</Button>
      </div>
      <form onSubmit={submit} className="mt-4 grid items-end gap-3 sm:grid-cols-[180px_minmax(0,1fr)_auto]">
        <SectionSelect sections={sections} current={current.id} />
        <label className="block min-w-0 text-sm font-medium text-ink-2">CSV file
          <input ref={input} type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="mt-1 block h-10 w-full rounded-[10px] border border-line bg-white pr-2 text-sm file:mr-3 file:h-full file:border-0 file:bg-bg-2 file:px-3 file:font-semibold" />
        </label>
        <Button disabled={!file || !!progress}><Upload className="size-4" aria-hidden /> {progress ?? `Upload to ${current.name}`}</Button>
      </form>
      {error && <p role="alert" className="mt-3 rounded-lg bg-danger-bg px-3 py-2 text-sm font-medium text-danger">{error}</p>}
      {done && (
        <div className="mt-4 space-y-3" role="status">
          {done.added.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-50 px-4 py-3 text-sm">
              <div><b className="text-brand-700">{done.added.length} {done.added.length === 1 ? "store" : "stores"} added to {current.name}.</b> Download their passwords now: they can&apos;t be shown again.</div>
              <Button type="button" size="sm" onClick={() => logins(done.added)}><Download className="size-4" aria-hidden /> Download logins</Button>
            </div>
          )}
          {done.added.some((a) => !a.exact) && <p className="rounded-xl bg-warn-bg px-4 py-3 text-sm text-warn">Placed in the middle of their PIN code, because the file has no lat and lng: {done.added.filter((a) => !a.exact).map((a) => a.name).join(", ")}.</p>}
          {done.errors.length > 0 && (
            <div className="rounded-xl bg-danger-bg px-4 py-3 text-sm text-danger"><b>{done.errors.length} not added</b><ul className="mt-1 max-h-48 list-disc space-y-1 overflow-y-auto pl-5">{done.errors.map((x) => <li key={x}>{x}</li>)}</ul></div>
          )}
        </div>
      )}
    </Card>
  );
}
