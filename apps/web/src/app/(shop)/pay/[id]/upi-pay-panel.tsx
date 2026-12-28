"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Button, Input } from "@/components/ui";
import { cn, inr } from "@/lib/utils";
import { ArrowUpRight, CheckCircle2, Clock, Copy, QrCode, ShieldCheck, Smartphone } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

interface Props {
  provider: "mock" | "upi_direct" | "razorpay";
  providerOrderId: string;
  amount: string;
  orderCode: string;
  back: string;
  qrDataUrl?: string | null;
  upiUri?: string | null;
  upiId?: string;
  upiName?: string;
  existingUtr?: string | null;
  razorpayKeyId?: string | null;
}

const UPI_APPS = [
  { id: "gpay", label: "GPay", scheme: "tez://upi/pay", accent: "border-[#dadce0] bg-white hover:bg-[#f8f9fa]" },
  { id: "phonepe", label: "PhonePe", scheme: "phonepe://pay", accent: "border-[#d8c7f5] bg-[#f7f2ff] hover:bg-[#efe6ff] text-[#4b1f92]" },
  { id: "paytm", label: "Paytm", scheme: "paytmmp://pay", accent: "border-[#bfe7fb] bg-[#f0faff] hover:bg-[#e1f5fe] text-[#005288]" },
  { id: "bhim", label: "Other UPI", scheme: "upi://pay", accent: "border-line bg-white hover:bg-bg-2" },
] as const;

function appHref(baseUri: string | null | undefined, scheme: string) {
  if (!baseUri) return "#";
  const query = baseUri.split("?")[1] ?? "";
  return `${scheme}?${query}`;
}

export function UpiPayPanel({
  provider,
  providerOrderId,
  amount,
  orderCode,
  back,
  qrDataUrl,
  upiUri,
  upiId,
  upiName,
  existingUtr,
  razorpayKeyId,
}: Props) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [utr, setUtr] = useState(existingUtr ?? "");
  const [submittedUtr, setSubmittedUtr] = useState<string | null>(existingUtr ?? null);
  const [copied, setCopied] = useState(false);

  async function copyUpi() {
    if (!upiId) return;
    try {
      await navigator.clipboard.writeText(upiId);
      setCopied(true);
      toast("UPI ID copied", "ok");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast("Copy failed — select and copy manually", "err");
    }
  }

  async function simulate(outcome: "success" | "failure") {
    setBusy(outcome);
    try {
      await api("/api/v1/payments/mock/complete", { body: { providerOrderId, outcome } });
      toast(outcome === "success" ? "Payment successful" : "Payment failed", outcome === "success" ? "ok" : "err");
      router.push(back);
    } catch (e) {
      toast((e as Error).message, "err");
      setBusy(null);
    }
  }

  async function submitUtr(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = utr.trim().replace(/\s+/g, "").toUpperCase();
    if (!/^[A-Z0-9]{10,22}$/.test(cleaned)) {
      return toast("Enter a valid 12-digit UTR / Transaction ID", "err");
    }
    setBusy("utr");
    try {
      const r = await api<{ utr: string }>("/api/v1/payments/upi/utr", { body: { providerOrderId, utr: cleaned } });
      setSubmittedUtr(r.utr);
      toast("UTR submitted — we'll confirm your order shortly", "ok");
      router.refresh();
    } catch (err) {
      toast((err as Error).message, "err");
    } finally {
      setBusy(null);
    }
  }

  async function openRazorpay() {
    if (!razorpayKeyId) return toast("Razorpay key is not configured", "err");
    setBusy("razorpay");
    try {
      if (!(window as unknown as { Razorpay?: unknown }).Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement("script");
          s.src = "https://checkout.razorpay.com/v1/checkout.js";
          s.onload = () => resolve();
          s.onerror = () => reject(new Error("Could not load Razorpay Checkout"));
          document.body.appendChild(s);
        });
      }
      const Rzp = (window as unknown as { Razorpay: new (opts: Record<string, unknown>) => { open: () => void } }).Razorpay;
      const rz = new Rzp({
        key: razorpayKeyId,
        amount: Math.round(Number(amount) * 100),
        currency: "INR",
        name: upiName || "Nearwell",
        description: `Order #${orderCode}`,
        order_id: providerOrderId,
        theme: { color: "#1f9d5c" },
        handler: () => {
          toast("Payment completed — confirming order…", "ok");
          router.push(back);
        },
        modal: { ondismiss: () => setBusy(null) },
      });
      rz.open();
    } catch (err) {
      toast((err as Error).message, "err");
      setBusy(null);
    }
  }

  const isDev = provider === "mock";
  const showQr = provider === "upi_direct" || isDev;

  return (
    <div className="space-y-4">
      {/* Mode Banner */}
      <div className="flex flex-col items-center gap-1.5 text-center">
        {isDev ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-900">
            Dev payment · no real money moves
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-brand-700">
            <ShieldCheck className="size-3.5" /> Secure live payment
          </span>
        )}
        <p className="text-xs font-medium text-ink-3">Order #{orderCode}</p>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink">{inr(amount)}</h1>
      </div>

      {/* UPI QR & App Intent UI */}
      {showQr && (
        <div className="space-y-4 rounded-2xl border border-line bg-bg-2/40 p-4">
          <div className="flex items-center justify-center gap-2 text-sm font-bold text-ink">
            <QrCode className="size-4 text-brand-600" />
            Scan &amp; pay with any UPI app
          </div>

          <div className="mx-auto flex w-fit flex-col items-center rounded-2xl border border-line bg-white p-3 shadow-sm">
            {qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrDataUrl} alt={`UPI QR code to pay ${inr(amount)}`} className={cn("size-48 rounded-lg", isDev && "opacity-75")} />
            ) : (
              <div className="grid size-48 place-items-center rounded-lg bg-bg-2 px-4 text-center text-xs text-ink-3">
                UPI ID not configured yet in Admin → Settings → Online Payments
              </div>
            )}
            {upiId && (
              <div className="mt-2.5 flex items-center gap-2 rounded-full bg-bg-2 px-3 py-1 text-xs">
                <span className="font-mono font-semibold text-ink">{upiId}</span>
                <button type="button" onClick={() => void copyUpi()} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline" aria-label="Copy UPI ID">
                  <Copy className="size-3.5" /> {copied ? "Copied" : "Copy"}
                </button>
              </div>
            )}
          </div>

          {/* 1-tap UPI app buttons */}
          <div className="space-y-2">
            <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-ink-3">
              <Smartphone className="size-3.5" /> Or tap to open on your phone
            </div>
            <div className="grid grid-cols-2 gap-2">
              {UPI_APPS.map((app) => (
                <a
                  key={app.id}
                  href={isDev || !upiUri ? undefined : appHref(upiUri, app.scheme)}
                  onClick={isDev ? (e) => { e.preventDefault(); toast("Dev mode: use Simulate buttons below", "ok"); } : undefined}
                  aria-disabled={!isDev && !upiUri}
                  className={cn(
                    "flex h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition",
                    app.accent,
                    !isDev && !upiUri && "pointer-events-none opacity-50",
                  )}
                >
                  {app.label}
                  <ArrowUpRight className="size-3.5 opacity-60" />
                </a>
              ))}
            </div>
          </div>

          {/* Live Direct UPI: UTR submission */}
          {provider === "upi_direct" && (
            submittedUtr ? (
              <div className="space-y-2 rounded-xl border border-brand-200 bg-brand-50 p-3.5 text-left">
                <div className="flex items-center gap-2 text-sm font-bold text-brand-800">
                  <Clock className="size-4 shrink-0" /> Payment proof received
                </div>
                <p className="text-xs leading-relaxed text-brand-900/80">
                  UTR <b className="font-mono">{submittedUtr}</b> is submitted for verification. Our team will confirm your order shortly.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-semibold">
                  <Link href={back} className="inline-flex items-center gap-1 text-brand-700 underline">
                    <CheckCircle2 className="size-3.5" /> View order status
                  </Link>
                  <button type="button" onClick={() => setSubmittedUtr(null)} className="text-ink-3 hover:text-ink">
                    Edit UTR
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={submitUtr} className="space-y-2.5 border-t border-line pt-3.5 text-left">
                <label className="block text-xs font-bold text-ink-2">
                  After paying, enter your 12-digit UTR / Ref ID
                </label>
                <Input
                  value={utr}
                  onChange={(e) => setUtr(e.target.value)}
                  placeholder="e.g. 436123456789"
                  maxLength={22}
                  className="bg-white font-mono text-sm"
                />
                <Button type="submit" size="lg" className="w-full" loading={busy === "utr"} disabled={!upiUri}>
                  I&apos;ve paid · Submit UTR
                </Button>
              </form>
            )
          )}
        </div>
      )}

      {/* Razorpay Live Checkout */}
      {provider === "razorpay" && (
        <div className="space-y-3">
          <Button size="lg" className="w-full" loading={busy === "razorpay"} onClick={() => void openRazorpay()}>
            Pay {inr(amount)} via Razorpay
          </Button>
          <p className="text-center text-xs text-ink-3">Supports GPay, PhonePe, Paytm, BHIM, UPI QR, Cards &amp; NetBanking.</p>
        </div>
      )}

      {/* Dev Payment simulation controls */}
      {isDev && (
        <div className="grid gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
          <p className="text-center text-xs font-semibold text-amber-900">Dev controls — simulate payment result</p>
          <Button size="lg" onClick={() => void simulate("success")} loading={busy === "success"}>
            Simulate successful payment
          </Button>
          <Button size="lg" variant="outline" onClick={() => void simulate("failure")} loading={busy === "failure"}>
            Simulate failed payment
          </Button>
        </div>
      )}

      <p className="flex items-center justify-center gap-1.5 text-[11px] text-ink-3">
        <ShieldCheck className="size-3.5 text-brand-600" />
        100% safe &amp; encrypted. We never store your UPI PIN or card details.
      </p>
    </div>
  );
}
