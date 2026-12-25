"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Button, Input } from "@/components/ui";
import { inr } from "@/lib/utils";
import { useState } from "react";

export function PriceRow({ testId, name, mrp, prep, price, active }: { testId: number; name: string; mrp: string; prep: string | null; price: string | null; active: boolean }) {
  const toast = useToast();
  const [p, setP] = useState(price ?? mrp);
  const [on, setOn] = useState(active);
  return (
    <div className="flex flex-wrap items-center gap-3 p-3 text-sm">
      <div className="min-w-48 flex-1"><b>{name}</b><div className="text-xs text-ink-3">MRP {inr(mrp)}{prep ? ` · ${prep}` : ""}</div></div>
      <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /> Offered</label>
      <Input className="h-9 w-28" value={p} onChange={(e) => setP(e.target.value)} inputMode="decimal" aria-label="Price" />
      <Button size="sm" onClick={async () => { try { await api("/api/v1/lab/prices", { method: "PUT", body: { testId, price: Number(p), active: on } }); toast("Saved"); } catch (e) { toast((e as Error).message, "err"); } }}>Save</Button>
    </div>
  );
}
