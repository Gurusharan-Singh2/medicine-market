"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Button, Input } from "@/components/ui";
import { BadgeCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

function Row({ label, value, action, children }: { label: string; value: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return (
    <div className="border-b border-line py-3 last:border-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold">{label}</div>
          <div className="truncate text-sm text-ink-3">{value}</div>
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

export function ProfileInfo({ name, email, phone, marketing }: { name: string | null; email: string | null; phone: string | null; marketing: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [edit, setEdit] = useState<"name" | "email" | "phone" | null>(null);
  const [val, setVal] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const open = (k: "name" | "email" | "phone", v: string | null) => { setEdit(k); setVal(k === "phone" ? "" : (v ?? "")); setSent(false); setCode(""); setDevCode(null); };
  const run = async (fn: () => Promise<void>) => { setBusy(true); try { await fn(); } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); } };
  const change = (k: "name" | "email" | "phone", v: string | null) => (
    <button onClick={() => (edit === k ? setEdit(null) : open(k, v))} className="shrink-0 text-sm font-semibold text-brand-600">{edit === k ? "Cancel" : v ? "Change" : "Add"}</button>
  );
  const save = (body: Record<string, unknown>) => run(async () => { await api("/api/v1/account/profile", { method: "PUT", body }); toast("Saved"); setEdit(null); router.refresh(); });

  return (
    <div>
      <Row label="Name" value={name ?? "Not added"} action={change("name", name)}>
        {edit === "name" && <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void save({ name: val }); }}><Input className="h-10" value={val} onChange={(e) => setVal(e.target.value)} autoFocus /><Button loading={busy}>Save</Button></form>}
      </Row>
      <Row label="Email address" value={email ?? "Not added"} action={change("email", email)}>
        {edit === "email" && <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void save({ email: val }); }}><Input className="h-10" type="email" value={val} onChange={(e) => setVal(e.target.value)} autoFocus /><Button loading={busy}>Save</Button></form>}
      </Row>
      <Row label="Mobile number" value={phone ? <span className="inline-flex items-center gap-1">+91 {phone} <BadgeCheck className="size-4 text-brand-600" aria-label="Verified" /></span> : "Not added"} action={change("phone", phone)}>
        {edit === "phone" && (
          <form className="mt-2 space-y-2" onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              if (!sent) { const r = await api<{ devCode?: string }>("/api/v1/account/phone", { body: { phone: val } }); setSent(true); setDevCode(r.devCode ?? null); }
              else { await api("/api/v1/account/phone", { body: { phone: val, code } }); toast("Mobile number updated"); setEdit(null); router.refresh(); }
            });
          }}>
            <div className="flex gap-2">
              <Input className="h-10" placeholder="New 10-digit mobile number" inputMode="tel" value={val} onChange={(e) => setVal(e.target.value)} disabled={sent} autoFocus />
              {sent && <Input className="h-10 w-32" placeholder="OTP" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} autoFocus />}
              <Button loading={busy}>{sent ? "Verify" : "Send OTP"}</Button>
            </div>
            {devCode && <p className="text-xs text-ink-3">Development mode — mock SMS code: {devCode}</p>}
          </form>
        )}
      </Row>
      <Row label="Offers & health tips" value="Receive occasional offers by SMS/email" action={
        <label className="relative inline-flex shrink-0 cursor-pointer items-center">
          <input type="checkbox" className="peer sr-only" defaultChecked={marketing} onChange={(e) => void save({ marketingConsent: e.target.checked })} />
          <span className="h-6 w-11 rounded-full bg-line transition peer-checked:bg-brand-600 after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
        </label>
      } />
    </div>
  );
}
