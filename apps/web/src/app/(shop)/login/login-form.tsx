"use client";
import { api } from "@/components/client/fetcher";
import { Button, Card, Field, Input } from "@/components/ui";
import { useCart } from "@/components/client/cart-context";
import { PORTALS } from "@/lib/portals";
import { BRAND } from "@/lib/utils";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const extractOtp = (raw: string) => {
  const m = raw.match(/\b(\d{6})\b/);
  return m ? m[1]! : raw.replace(/\D/g, "").slice(0, 6);
};

export function LoginForm({ next, googleEnabled = false, showGoogle = true, initialError }: { next?: string; googleEnabled?: boolean; showGoogle?: boolean; initialError?: string }) {
  const router = useRouter();
  const { refresh } = useCart();
  const [target, setTarget] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [err, setErr] = useState<string | null>(
    initialError === "google_not_configured"
      ? "Google Sign-In is not configured yet (add GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in Vercel)."
      : initialError === "google_access_denied"
        ? "Google blocked access. Publish the app or add your email as a Test User in Google Cloud Console."
        : initialError === "google_missing_state" || initialError === "google_state_mismatch"
          ? "Login session cookie was lost during redirect — please try Continue with Google again."
          : initialError === "google_failed"
            ? "Google Sign-In was cancelled or failed. Please try again."
            : initialError || null,
  );
  const [busy, setBusy] = useState(false);
  const verifyingRef = useRef(false);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  // WebOTP API: auto-fills real SMS OTPs formatted with `@domain #123456` on supported mobile browsers.
  useEffect(() => {
    if (!sent || typeof window === "undefined" || !("OTPCredential" in window)) return;
    const ac = new AbortController();
    (navigator.credentials as { get: (opts: unknown) => Promise<{ code?: string } | null> })
      .get({ otp: { transport: ["sms"] }, signal: ac.signal })
      .then((cred) => {
        const otp = cred?.code ? extractOtp(cred.code) : "";
        if (otp.length === 6) {
          setCode(otp);
          void verifyCode(otp);
        }
      })
      .catch(() => {});
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run only when OTP step opens
  }, [sent]);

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

  async function verifyCode(val: string) {
    if (val.length !== 6 || verifyingRef.current) return;
    verifyingRef.current = true;
    await run(async () => {
      await done(await api<{ redirect: string }>("/api/v1/auth/otp/verify", { body: { target, code: val } }));
    });
    verifyingRef.current = false;
  }

  async function sendOtp() {
    await run(async () => {
      const r = await api<{ devCode?: string }>("/api/v1/auth/otp/request", { body: { target } });
      setSent(true);
      setCode("");
      setDevCode(r.devCode ?? null);
      setResendIn(30);
    });
  }

  async function pasteOtp() {
    try {
      const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { Clipboard?: { read: () => Promise<{ value?: string }> } } } }).Capacitor;
      let text = "";
      if (cap?.isNativePlatform?.() && cap.Plugins?.Clipboard?.read) {
        const res = await cap.Plugins.Clipboard.read();
        text = res?.value ?? "";
      } else {
        text = await navigator.clipboard.readText();
      }
      const otp = extractOtp(text);
      if (otp.length === 6) {
        setErr(null);
        setCode(otp);
        void verifyCode(otp);
      } else {
        setErr("No 6-digit OTP found in clipboard.");
      }
    } catch {
      setErr("Clipboard access blocked — long-press the box and tap Paste.");
    }
  }

  function handleCodeChange(raw: string) {
    const clean = extractOtp(raw);
    setCode(clean);
    if (clean.length === 6) {
      void verifyCode(clean);
    }
  }

  return (
    <Card className="p-5">
      <h1 className="text-xl font-bold">Welcome to {BRAND}</h1>
      <p className="mt-1 text-sm text-ink-3">Sign in with a code. No password needed.</p>
      {err && <p className="mt-3 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger" role="alert">{err}</p>}
      <form
        className="mt-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!sent) void sendOtp();
          else void verifyCode(code);
        }}
      >
        <Field label="Mobile number or email">
          <Input
            name="tel"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="10-digit mobile number"
            inputMode="tel"
            autoComplete="tel"
            disabled={sent}
            required
          />
        </Field>

        {sent && (
          <Field
            label="Enter the 6-digit code"
            hint={devCode ? `Testing mode — OTP not sent. Code: ${devCode}` : "Sent to your WhatsApp/phone/email. Valid for 5 minutes."}
          >
            <div className="flex gap-2">
              <Input
                id="otp-input"
                name="otp"
                value={code}
                onChange={(e) => handleCodeChange(e.target.value)}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData("text");
                  if (pasted) {
                    e.preventDefault();
                    handleCodeChange(pasted);
                  }
                }}
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="• • • • • •"
                className="text-center text-lg font-bold tracking-[0.45em]"
                required
                autoFocus
              />
              <Button type="button" variant="outline" onClick={() => void pasteOtp()} className="shrink-0">
                Paste
              </Button>
            </div>
          </Field>
        )}

        <Button className="w-full" size="lg" loading={busy}>{sent ? "Verify & continue" : "Send code"}</Button>

        {sent && (
          <div className="flex items-center justify-between text-xs text-ink-3">
            <button type="button" className="hover:text-ink" onClick={() => { setSent(false); setCode(""); setErr(null); }}>
              Change number
            </button>
            {resendIn > 0 ? (
              <span>Resend in {resendIn}s</span>
            ) : (
              <button type="button" className="font-semibold text-brand-700" onClick={() => void sendOtp()} disabled={busy}>
                Resend OTP
              </button>
            )}
          </div>
        )}

        <p className="text-xs text-ink-3">By continuing you agree to the Terms and Privacy Policy (drafts). We use your number only for login and order updates.</p>
      </form>

      {showGoogle && (
        <>
          <div className="my-4 flex items-center gap-3 text-xs text-ink-3">
            <span className="h-px flex-1 bg-line" />
            <span>or</span>
            <span className="h-px flex-1 bg-line" />
          </div>
          <a
            href={`/api/v1/auth/google?next=${encodeURIComponent(next ?? "/")}`}
            className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-white text-sm font-semibold text-ink hover:bg-bg-2"
          >
            <svg className="size-4" viewBox="0 0 24 24" aria-hidden>
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
            Continue with Google
          </a>
          {!googleEnabled && <p className="mt-1.5 text-center text-[11px] text-ink-3">Google Sign-In activates once OAuth keys are added in Vercel.</p>}
        </>
      )}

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
