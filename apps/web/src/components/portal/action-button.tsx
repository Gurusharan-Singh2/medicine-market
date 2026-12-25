"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Button } from "@/components/ui";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

/** Posts to an API endpoint, optionally asking for a reason inline, then refreshes server data. */
export function ActionButton({ url, body, children, variant = "secondary", askReason, reasonLabel = "Reason", done = "Done", method = "POST" }: { url: string; body?: Record<string, unknown>; children: ReactNode; variant?: "primary" | "secondary" | "outline" | "danger" | "ghost" | "teal"; askReason?: boolean; reasonLabel?: string; done?: string; method?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  async function run(extra?: Record<string, unknown>) {
    setBusy(true);
    try {
      await api(url, { method, body: { ...body, ...extra } });
      toast(done);
      setAsking(false);
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }
  if (asking)
    return (
      <form className="flex flex-wrap items-center gap-1" onSubmit={(e) => { e.preventDefault(); if (reason.trim()) void run({ reason }); }}>
        <input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder={reasonLabel} className="h-8 w-44 rounded-lg border border-line px-2 text-xs" />
        <Button size="sm" variant={variant} loading={busy}>Confirm</Button>
        <Button size="sm" variant="ghost" type="button" onClick={() => setAsking(false)}>×</Button>
      </form>
    );
  return <Button size="sm" variant={variant} loading={busy} onClick={() => (askReason ? setAsking(true) : void run())}>{children}</Button>;
}
