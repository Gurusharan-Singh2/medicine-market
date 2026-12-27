"use client";
import { api } from "@/components/client/fetcher";
import { Button } from "@/components/ui";
import { useCart } from "@/components/client/cart-context";
import { cn } from "@/lib/utils";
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
  const [byEmail, setByEmail] = useState(false);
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
    let ok = false;
    await run(async () => {
      const r = await api<{ redirect: string }>("/api/v1/auth/otp/verify", { body: { target, code: val } });
      ok = true;
      await done(r);
    });
    if (!ok) setCode(""); // empty boxes for the next try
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

  const digits = /^[\d\s-]*$/.test(target);
  const shown = byEmail ? target : digits ? `+91 ${target.replace(/\D/g, "").replace(/^(\d{5})(\d{5})$/, "$1 $2")}` : target;
  const switchTo = (email: boolean) => { setByEmail(email); setTarget(""); setSent(false); setCode(""); setErr(null); };
  const link = "font-semibold text-brand-700 underline-offset-2 hover:underline";

  return (
    <div>
      <h1 className="text-balance text-2xl font-extrabold leading-[1.120] tracking-tight md:text-[31px]">{sent ? "Type the 6\u2011digit code" : "Medicines are one code away"}</h1>
      <p className="mt-2 text-[15px] text-ink-2 md:text-base">
        {sent ? <>Sent to <span className="break-all font-semibold text-ink">{shown}</span> <button type="button" className={cn(link, "ml-1")} onClick={() => { setSent(false); setCode(""); setErr(null); }}>Change</button></> : "Sign in with a code, no password."}
      </p>
      {err && <p className="mt-3 rounded-xl bg-danger-bg px-3 py-2 text-sm text-danger" role="alert">{err}</p>}
      <form
        className="mt-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!sent) void sendOtp();
          else void verifyCode(code);
        }}
      >
        {!sent ? (
          <>
            <div className="mb-2 flex items-center justify-between gap-3 text-sm md:text-[15px]">
              <label htmlFor="login-target" className="font-semibold">{byEmail ? "Email" : "Mobile number"}</label>
              <button type="button" className={cn(link, "-my-2 py-2")} onClick={() => switchTo(!byEmail)}>{byEmail ? "Use mobile number" : "Use email"}</button>
            </div>
            <div className="flex h-14 items-center rounded-2xl border-[1.5px] border-[#cfd8d3] bg-white px-4 focus-within:border-brand-600 focus-within:ring-4 focus-within:ring-brand-600/15">
              {!byEmail && digits && <span className="mr-3 border-r-[1.5px] border-line pr-3 font-semibold" aria-hidden>+91</span>}
              <input
                key={byEmail ? "email" : "tel"}
                id="login-target"
                name={byEmail ? "email" : "tel"}
                type={byEmail ? "email" : "text"}
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder={byEmail ? "you@example.com" : "10-digit number"}
                inputMode={byEmail ? "email" : "tel"}
                autoComplete={byEmail ? "email" : "tel"}
                className="login-field h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-ink-3"
                required
              />
            </div>
          </>
        ) : (
          <>
            {/* One real field over six boxes, so that pasting and filling in from an SMS work. */}
            <div className="group relative">
              <div className="flex gap-1.5 md:gap-2.5" aria-hidden>
                {Array.from({ length: 6 }, (_, i) => (
                  <span key={i} className={cn("grid h-14 min-w-0 flex-1 place-items-center rounded-2xl border-2 border-[#cfd8d3] bg-white text-2xl font-bold md:h-[62px]", i === Math.min(code.length, 5) && "group-focus-within:border-brand-600 group-focus-within:ring-4 group-focus-within:ring-brand-600/15")}>
                    {code[i] ?? (i === code.length && <i className="login-caret hidden h-6 w-0.5 bg-brand-600 group-focus-within:block" />)}
                  </span>
                ))}
              </div>
              <input
                id="otp-input"
                name="otp"
                aria-label="6-digit code"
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
                className="absolute inset-0 size-full cursor-text rounded-2xl text-base opacity-0"
                required
                autoFocus
              />
            </div>
            <div className="mt-1.5 flex items-start justify-between gap-4 text-[13px] text-ink-3"><p className="py-1.5">{devCode ? `Testing mode, code not sent. Code: ${devCode}` : "It can take a minute. The code works for 5 minutes."}</p><button type="button" className={cn(link, "shrink-0 py-1.5 text-sm")} onClick={() => void pasteOtp()}>Paste code</button></div>
          </>
        )}

        <Button className={cn("h-14! w-full rounded-2xl! text-[17px]!", sent ? "mt-2" : "mt-3.5")} size="lg" loading={busy}>{sent ? "Sign in" : "Send code"}</Button>

        {sent ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 text-sm text-ink-2">
            {resendIn > 0 ? <span className="py-2 tabular-nums">Send again in 0:{String(resendIn).padStart(2, "0")}</span> : <button type="button" className={cn(link, "py-2")} onClick={() => void sendOtp()} disabled={busy}>Send again</button>}
            <button type="button" className={cn(link, "py-2")} onClick={() => switchTo(!byEmail)}>{byEmail ? "Use mobile number" : "Use email"}</button>
          </div>
        ) : null}
      </form>

      {!sent && showGoogle && (
        <>
          <div className="my-3.5 flex items-center gap-3.5 text-sm text-ink-3 before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or</div>
          <a href={`/api/v1/auth/google?next=${encodeURIComponent(next ?? "/")}`} className="flex h-[52px] w-full items-center justify-center gap-3 rounded-2xl border-[1.5px] border-line bg-white font-semibold text-ink hover:bg-bg-2">
            <svg className="size-5" viewBox="0 0 24 24" aria-hidden>
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
            Continue with Google
          </a>
          {!googleEnabled && <p className="mt-1.5 text-center text-xs text-ink-3">Google Sign-In activates once OAuth keys are added in Vercel.</p>}
        </>
      )}

      {!sent && <p className="mt-3.5 text-xs leading-relaxed text-ink-3">By continuing you agree to the <Link href="/legal/terms" className="underline underline-offset-2">Terms</Link> and <Link href="/legal/privacy-policy" className="underline underline-offset-2">Privacy Policy</Link> (drafts). We use your number only for login and order updates.</p>}
    </div>
  );
}
