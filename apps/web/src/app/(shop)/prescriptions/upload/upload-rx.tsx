"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Button, Card, Field, Input, Textarea } from "@/components/ui";
import { Camera, FileUp, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

export function UploadRx({ next }: { next: string }) {
  const router = useRouter();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const cam = useRef<HTMLInputElement>(null);
  const gal = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <h1 className="text-xl font-bold">Upload prescription</h1>
      <Card className="space-y-2 p-4 text-sm text-ink-2">
        <p>A valid prescription should show the doctor&apos;s name and registration number, patient name, date, and the medicines prescribed.</p>
        <p className="flex items-center gap-1.5 text-xs text-ink-3"><Lock className="size-3.5" /> Stored privately. Only you and authorised pharmacists can view it.</p>
      </Card>
      <form
        ref={form}
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!file) return toast("Choose a photo or PDF", "err");
          const fd = new FormData(form.current!);
          fd.set("file", file);
          setBusy(true);
          try {
            await api("/api/v1/prescriptions", { form: fd });
            toast("Prescription uploaded");
            router.push(next);
            router.refresh();
          } catch (err) {
            toast((err as Error).message, "err");
            setBusy(false);
          }
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => cam.current?.click()} className="flex flex-col items-center gap-2 rounded-card border border-dashed border-brand-500 bg-brand-50 p-5 text-sm font-semibold text-brand-700"><Camera className="size-6" /> Take photo</button>
          <button type="button" onClick={() => gal.current?.click()} className="flex flex-col items-center gap-2 rounded-card border border-dashed border-line bg-white p-5 text-sm font-semibold"><FileUp className="size-6" /> Gallery or PDF</button>
        </div>
        <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <input ref={gal} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        {file && <p className="text-sm">Selected: <b>{file.name}</b> ({Math.round(file.size / 1024)} KB)</p>}
        <Field label="Patient name (optional)"><Input name="patientName" /></Field>
        <Field label="Doctor name (optional)"><Input name="doctorName" /></Field>
        <Field label="Notes for the pharmacist (optional)"><Textarea name="note" maxLength={500} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="assist" value="1" className="accent-[var(--brand-500)]" /> I&apos;d like a pharmacist to help me order from this prescription</label>
        <Button size="lg" className="w-full" loading={busy}>Upload</Button>
      </form>
    </div>
  );
}
