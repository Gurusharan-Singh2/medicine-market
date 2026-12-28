"use client";
import { api } from "@/components/client/fetcher";
import { Sheet } from "@/components/client/sheet";
import { useAdminSave } from "@/components/portal/use-admin-save";
import { Badge, Button, Skeleton } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { assignmentChoices } from "@medical/core";
import { useState } from "react";

type Choices = Awaited<ReturnType<typeof assignmentChoices>>;

/** Lets an admin give an order to a pharmacy or rider of choice. */
export function AssignButton({ orderId, what }: { orderId: number; what: "pharmacy" | "rider" }) {
  const { save, busy } = useAdminSave();
  const [open, setOpen] = useState(false);
  const [c, setC] = useState<Choices | null>(null);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<number | null>(null);
  const [agreed, setAgreed] = useState(false);
  const rider = what === "rider";

  function show() {
    setOpen(true);
    setC(null);
    setError("");
    setPicked(null);
    setAgreed(false);
    api<Choices>(`/api/v1/admin/orders/${orderId}/choices`).then(setC).catch((e: Error) => setError(e.message));
  }
  async function assign() {
    const done = await save(rider ? { action: "order.assign_partner", orderId, partnerId: picked } : { action: "order.assign_vendor", orderId, vendorId: picked, accepted: agreed }, rider ? "Rider assigned" : agreed ? "Pharmacy assigned" : "Order sent to the pharmacy");
    if (done) setOpen(false);
  }

  const allowed = c && (rider ? c.canAssignRider : c.canAssignPharmacy);
  const rows = !c ? [] : rider
    ? c.riders.map((r) => ({ id: r.id, name: r.name, off: r.current || !!r.busyWith, tag: r.current ? ["Has this order", "blue"] as const : r.busyWith ? [`On #${r.busyWith}`, "amber"] as const : r.online ? ["Online", "green"] as const : ["Offline", "gray"] as const, text: [r.km !== null && `${r.km} km from the pharmacy`, r.phone].filter(Boolean).join(", ") }))
    : c.pharmacies.map((v) => ({ id: v.id, name: v.name, off: (v.current && c.status !== "awaiting_vendor") || v.missing.length > 0, tag: v.current ? ["Has this order", "blue"] as const : v.missing.length ? ["Items missing", "red"] as const : v.open ? ["Open", "green"] as const : ["Closed", "gray"] as const, text: v.missing.length ? `Not in stock: ${v.missing.join(", ")}` : `${v.km} km from the customer` }));

  return (
    <>
      <Button size="sm" variant="secondary" onClick={show}>{rider ? "Choose rider" : "Choose pharmacy"}</Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`${rider ? "Choose a rider" : "Choose a pharmacy"}${c ? ` for #${c.code}` : ""}`}>
        {error ? <p className="text-sm font-semibold text-danger">{error}</p> : !c ? <Skeleton className="h-60" /> : !allowed ? (
          <p className="text-sm text-ink-2">{rider ? (c.status === "awaiting_vendor" ? "The pharmacy has not accepted this order yet. Assign a pharmacy first." : "The rider of this order can't be changed any more.") : "A rider is already on this order, or it was picked up, so the pharmacy can't be changed any more."}</p>
        ) : (
          <div className="space-y-4">
            <div role="radiogroup" aria-label={rider ? "Riders" : "Pharmacies"} className="max-h-[52vh] space-y-2 overflow-y-auto">
              {rows.map((r) => (
                <button key={r.id} type="button" role="radio" aria-checked={picked === r.id} disabled={r.off} onClick={() => setPicked(r.id)} className={cn("flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left disabled:opacity-55", picked === r.id ? "border-brand-600 bg-brand-50" : "border-line enabled:hover:border-brand-500")}>
                  <span className="min-w-0"><b className="block truncate text-sm">{r.name}</b><span className="block text-xs text-ink-3">{r.text}</span></span>
                  <Badge tone={r.tag[1]} className="shrink-0">{r.tag[0]}</Badge>
                </button>
              ))}
              {!rows.length && <p className="py-6 text-center text-sm text-ink-3">{rider ? "No approved riders yet." : "No approved pharmacies yet."}</p>}
            </div>
            {!rider && (
              <label className="flex cursor-pointer items-start gap-3 text-sm">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-4 accent-[var(--brand-600)]" />
                <span><b className="block font-semibold">The pharmacy has already agreed</b><span className="text-xs text-ink-3">The order starts at once. Otherwise the pharmacy gets a request and must accept it in time.</span></span>
              </label>
            )}
            {rider && picked !== null && !c.riders.find((r) => r.id === picked)?.online && <p className="rounded-xl bg-warn-bg px-3.5 py-2.5 text-sm font-semibold text-warn">This rider is offline. Please call them, too.</p>}
            <Button className="w-full" loading={busy} disabled={picked === null} onClick={assign}>{rider ? "Assign rider" : "Assign pharmacy"}</Button>
          </div>
        )}
      </Sheet>
    </>
  );
}
