"use client";
import { api } from "@/components/client/fetcher";
import { Button, Card, Field, Input } from "@/components/ui";
import { useCart } from "@/components/client/cart-context";
import { PORTALS } from "@/lib/portals";
import { BRAND } from "@/lib/utils";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const { refresh } = useCart();
  const [target, setTarget] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<void>) {
    setErr(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const done = async (r: { redirect: string }) => {
    await refresh();
    router.push(next ?? r.redirect);
    router.refresh();
  };

  return (
    <Card className="p-5">
      <h1 className="text-xl font-bold">Welcome to {BRAND}</h1>
      <p className="mt-1 text-sm text-ink-3">Sign in with a code. No password needed.</p>
      {err && <p className="mt-3 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger" role="alert">{err}</p>}
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              if (!sent) {
                const r = await api<{ devCode?: string }>("/api/v1/auth/otp/request", { body: { target } });
                setSent(true);
                setDevCode(r.devCode ?? null);
              } else {
                await done(await api<{ redirect: string }>("/api/v1/auth/otp/verify", { body: { target, code } }));
              }
            });
          }}
        >
          <Field label="Mobile number or email">
            <Input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="10-digit mobile number" inputMode="tel" autoComplete="tel" disabled={sent} required />
          </Field>
          {sent && (
            <Field label="Enter the 6-digit code" hint={devCode ? `Development mode — mock SMS code: ${devCode}` : "Sent by SMS. Valid for 5 minutes."}>
              <Input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" required autoFocus />
            </Field>
          )}
          <Button className="w-full" size="lg" loading={busy}>{sent ? "Verify & continue" : "Send code"}</Button>
          {sent && <button type="button" className="w-full text-sm text-ink-3" onClick={() => { setSent(false); setCode(""); }}>Change number</button>}
          <p className="text-xs text-ink-3">By continuing you agree to the Terms and Privacy Policy (drafts). We use your number only for login and order updates.</p>
        </form>
      <div className="mt-5 border-t border-line pt-4 text-sm text-ink-3">
        Do you work with us?
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 font-semibold text-brand-700">
          <Link href={PORTALS.delivery.login}>Delivery partner</Link>
          <Link href={PORTALS.vendor.login}>Pharmacy</Link>
          <Link href={PORTALS.lab.login}>Lab</Link>
          <Link href={PORTALS.doctor.login}>Doctor</Link>
        </div>
      </div>
    </Card>
  );
}
