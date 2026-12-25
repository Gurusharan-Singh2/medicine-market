"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import { ImageUp } from "lucide-react";
import { useRef, useState } from "react";

/** Picture picker: uploads to public storefront storage and reports the new address. `fallback` is shown while nothing is set. */
export function ImageField({ value, onChange, fallback, label = "Picture", hint, className }: { value: string; onChange: (url: string) => void | Promise<void>; fallback?: string | null; label?: string; hint?: string; className?: string }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const shown = value || fallback;
  async function upload(file: File) {
    setBusy(true);
    try {
      const form = new FormData();
      form.set("file", file);
      await onChange((await api<{ url: string }>("/api/v1/admin/media", { form })).url);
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
        <div className="mt-1 flex flex-wrap gap-1">
          <Button type="button" size="sm" variant="outline" loading={busy} onClick={() => input.current?.click()}>{value ? "Change" : "Upload"}</Button>
          {value && <Button type="button" size="sm" variant="ghost" onClick={() => void onChange("")}>{fallback ? "Use default" : "Remove"}</Button>}
        </div>
        {hint && <div className="mt-1 text-xs text-ink-3">{hint}</div>}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label={`Upload ${label.toLowerCase()}`} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
    </div>
  );
}
