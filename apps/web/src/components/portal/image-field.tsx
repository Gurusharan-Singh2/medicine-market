"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import { ImageUp } from "lucide-react";
import { useRef, useState } from "react";

const QUALITY_OPTIONS = [
  { value: 60, label: "60% (Smallest)" },
  { value: 75, label: "75% (Balanced)" },
  { value: 85, label: "85% (Recommended)" },
  { value: 92, label: "92% (High)" },
  { value: 98, label: "98% (Lossless-like)" },
] as const;

const fmtKb = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Picture picker: converts uploads to WebP at the selected quality and reports the new address. `fallback` is shown while nothing is set. */
export function ImageField({ value, onChange, fallback, label = "Picture", hint, className, format }: { value: string; onChange: (url: string) => void | Promise<void>; fallback?: string | null; label?: string; hint?: string; className?: string; format?: "jpeg" }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [quality, setQuality] = useState(85);
  const shown = value || fallback;
  async function upload(file: File) {
    setBusy(true);
    try {
      const form = new FormData();
      form.set("file", file);
      if (format === "jpeg") form.set("format", "jpeg");
      else form.set("quality", String(quality));
      const res = await api<{ url: string; quality?: number; originalSize?: number; size?: number }>("/api/v1/admin/media", { form });
      await onChange(res.url);
      if (res.originalSize && res.size) {
        toast(format === "jpeg" ? `Optimized as JPEG — ${fmtKb(res.originalSize)} → ${fmtKb(res.size)}` : `Converted to WebP (${res.quality ?? quality}%) — ${fmtKb(res.originalSize)} → ${fmtKb(res.size)}`);
      }
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-bg-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- preview of an SVG or upload */}
        {shown ? <img src={shown} alt="" className="size-full object-contain" /> : <ImageUp className="size-6 text-ink-3" aria-hidden />}
      </span>
      <div className="min-w-0">
        <div className="text-[13px] font-medium text-ink-2">{label}</div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {format !== "jpeg" && (
            <select
              aria-label="WebP quality"
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              disabled={busy}
              className="h-8 rounded-lg border border-line bg-white px-2 text-xs text-ink-2"
            >
              {QUALITY_OPTIONS.map((q) => (
                <option key={q.value} value={q.value}>WebP {q.label}</option>
              ))}
            </select>
          )}
          <Button type="button" size="sm" variant="outline" loading={busy} onClick={() => input.current?.click()}>{value ? "Change" : "Upload"}</Button>
          {value && <Button type="button" size="sm" variant="ghost" onClick={() => void onChange("")}>{fallback ? "Use default" : "Remove"}</Button>}
        </div>
        {hint && <div className="mt-1 text-xs text-ink-3">{hint}</div>}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label={`Upload ${label.toLowerCase()}`} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
    </div>
  );
}
