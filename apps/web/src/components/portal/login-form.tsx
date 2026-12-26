"use client";
import { api } from "@/components/client/fetcher";
import type { Portal } from "@/lib/portals";
import { Eye, EyeOff, KeyRound, Lock, UserRound } from "lucide-react";
import { useState, type ReactNode } from "react";

const input = "portal-field h-14 w-full rounded-2xl border border-white/35 bg-white/12 pl-12 pr-4 text-base text-white placeholder:text-white/60 focus:border-white focus:outline-white!";
const icon = "pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-white/75";

/** Email or mobile number and password, on the dark background of a portal's login page. */
export function PortalLoginForm({ portal, next, loginLabel, color, footer }: { portal: Exclude<Portal, "shop">; next?: string; loginLabel: string; color: string; footer?: ReactNode }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [needTotp, setNeedTotp] = useState(false);
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setErr(null);
    setBusy(true);
    try {
      const r = await api<{ redirect: string; needsTotp?: boolean }>("/api/v1/auth/login", { body: { portal, email: email.trim(), password, totp: totp || undefined } });
      if (!r.needsTotp) return location.assign(next ?? r.redirect);
      setNeedTotp(true);
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      {err && <p role="alert" className="rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-danger">{err}</p>}
      <label className="block text-sm font-semibold">{loginLabel}
        <span className="relative mt-1.5 block"><UserRound className={icon} aria-hidden />
        <input className={`${input} font-normal`} value={email} onChange={(e) => setEmail(e.target.value)} type="text" inputMode="email" autoCapitalize="none" autoComplete="username" required /></span>
      </label>
      <label className="block text-sm font-semibold">Password
        <span className="relative mt-1.5 block">
          <Lock className={icon} aria-hidden />
          <input className={`${input} pr-14 font-normal`} value={password} onChange={(e) => setPassword(e.target.value)} type={show ? "text" : "password"} autoComplete="current-password" required />
          <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 grid w-14 place-items-center rounded-2xl focus-visible:outline-white">{show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</button>
        </span>
      </label>
      {needTotp && (
        <label className="block text-sm font-semibold">Two-factor code
          <span className="relative mt-1.5 block"><KeyRound className={icon} aria-hidden /><input className={`${input} font-normal tracking-[0.3em]`} value={totp} onChange={(e) => setTotp(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" autoFocus required /></span>
          <span className="mt-1.5 block text-xs font-normal text-white/80">6 digits from your authenticator app</span>
        </label>
      )}
      <button disabled={busy} className="h-14 w-full rounded-2xl bg-white text-lg font-bold transition-opacity hover:opacity-90 focus-visible:outline-white disabled:opacity-60" style={{ color }}>{busy ? "Signing in…" : "Sign in"}</button>
      {footer && <p className="text-center text-[15px] text-white/85 md:text-left">{footer}</p>}
    </form>
  );
}
