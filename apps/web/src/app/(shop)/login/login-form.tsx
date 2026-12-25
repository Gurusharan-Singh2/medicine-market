"use client";
import { api } from "@/components/client/fetcher";
import { Button, Card, Field, Input } from "@/components/ui";
import { useCart } from "@/components/client/cart-context";
import { BRAND } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function LoginForm({ next, staff: staffDefault }: { next?: string; staff?: boolean }) {
  const router = useRouter();
  const { refresh } = useCart();
  const [mode, setMode] = useState<"otp" | "staff">(staffDefault ? "staff" : "otp");
  const [target, setTarget] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [needTotp, setNeedTotp] = useState(false);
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
      <div className="mt-4 grid grid-cols-2 rounded-xl bg-bg-2 p-1 text-sm font-semibold">
        <button className={`rounded-lg py-2 ${mode === "otp" ? "bg-white shadow-card" : "text-ink-3"}`} onClick={() => setMode("otp")}>Customer</button>
        <button className={`rounded-lg py-2 ${mode === "staff" ? "bg-white shadow-card" : "text-ink-3"}`} onClick={() => setMode("staff")}>Partner / Staff</button>
      </div>
      {err && <p className="mt-3 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger" role="alert">{err}</p>}
      {mode === "otp" ? (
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
      ) : (
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const r = await api<{ redirect: string; needsTotp?: boolean }>("/api/v1/auth/login", { body: { email, password, totp: totp || undefined } });
              if (r.needsTotp) setNeedTotp(true);
              else await done(r);
            });
          }}
        >
          <Field label="Email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required /></Field>
          <Field label="Password"><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></Field>
          {needTotp && (
            <Field label="Two-factor code" hint="From your authenticator app. In development run: npm run admin:totp">
              <Input value={totp} onChange={(e) => setTotp(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoFocus required />
            </Field>
          )}
          <Button className="w-full" size="lg" loading={busy}>Sign in</Button>
          <p className="text-xs text-ink-3">For pharmacies, delivery partners, labs, doctors, support staff and administrators.</p>
        </form>
      )}
    </Card>
  );
}
