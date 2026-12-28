"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { AddressDialog, type EditableAddress } from "@/components/shop/address-form";
import { Badge, Card } from "@/components/ui";
import { Briefcase, Home, MapPin, MoreVertical, Plus, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

function LabelIcon({ label }: { label: string }) {
  const l = label.toLowerCase();
  const I = l.includes("work") || l.includes("office") ? Briefcase : l.includes("home") ? Home : l.includes("family") || l.includes("friend") ? Users : MapPin;
  return <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-warn-bg text-warn"><I className="size-5" /></span>;
}

function Menu({ a, onEdit }: { a: EditableAddress; onEdit: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && (setOpen(false), setConfirm(false));
    document.addEventListener("click", h);
    return () => document.removeEventListener("click", h);
  }, []);
  const act = async (fn: () => Promise<unknown>, msg: string) => { try { await fn(); toast(msg); setOpen(false); router.refresh(); } catch (e) { toast((e as Error).message, "err"); } };
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} className="grid size-9 place-items-center rounded-full text-brand-600 hover:bg-bg-2" aria-label={`Options for ${a.label}`} aria-expanded={open}>
        <MoreVertical className="size-5" />
      </button>
      {open && (
        <div className="absolute right-0 top-10 z-20 w-44 overflow-hidden rounded-xl border border-line bg-white py-1 text-sm shadow-pop">
          <button className="block w-full px-4 py-2 text-left hover:bg-bg-2" onClick={() => { setOpen(false); onEdit(); }}>Edit</button>
          {!a.isDefault && <button className="block w-full px-4 py-2 text-left hover:bg-bg-2" onClick={() => act(() => api(`/api/v1/addresses?id=${a.id}`, { method: "PUT", body: { isDefault: true } }), "Default address updated")}>Set as default</button>}
          {confirm ? (
            <button className="block w-full px-4 py-2 text-left font-semibold text-danger hover:bg-danger-bg" onClick={() => act(() => api(`/api/v1/addresses?id=${a.id}`, { method: "DELETE" }), "Address removed")}>Tap again to delete</button>
          ) : (
            <button className="block w-full px-4 py-2 text-left text-danger hover:bg-danger-bg" onClick={() => setConfirm(true)}>Delete</button>
          )}
        </div>
      )}
    </div>
  );
}

export function AddressList({ addresses }: { addresses: EditableAddress[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<EditableAddress | "new" | null>(null);
  return (
    <>
      <button onClick={() => setEditing("new")} className="flex items-center gap-2 py-1 text-[15px] font-semibold text-brand-600"><Plus className="size-5" /> Add new address</button>
      {addresses.length > 0 && (
        <Card className="divide-y divide-line">
          {addresses.map((a) => (
            <div key={a.id} className="flex items-start gap-3 p-4">
              <LabelIcon label={a.label} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><b>{a.label}</b>{a.isDefault && <Badge tone="green">Default</Badge>}</div>
                <p className="mt-0.5 text-sm leading-relaxed text-ink-2">{[a.line1, a.line2, a.landmark && `Near ${a.landmark}`, a.city, a.pincode].filter(Boolean).join(", ")}</p>
                {a.line1 && a.recipientName && a.phone ? (
                  <p className="text-xs text-ink-3">{a.recipientName} · {a.phone}</p>
                ) : (
                  <button type="button" onClick={() => setEditing(a)} className="mt-1.5 rounded-full bg-warn-bg px-3 py-1.5 text-[13px] font-semibold text-warn">{a.line1 ? "Add name and mobile number" : "Add house number"}</button>
                )}
              </div>
              <Menu a={a} onEdit={() => setEditing(a)} />
            </div>
          ))}
        </Card>
      )}
      {editing !== null && (
        <AddressDialog
          key={editing === "new" ? "new" : editing.id}
          address={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}
    </>
  );
}
