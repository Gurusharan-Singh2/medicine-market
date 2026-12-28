import { Card } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { buildUpiUri, getSetting } from "@medical/core";
import { db, labBookings, orders, payments } from "@medical/database";
import { and, eq } from "drizzle-orm";
import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { UpiPayPanel } from "./upi-pay-panel";

export const metadata = { title: "Payment", robots: { index: false } };

export default async function Pay({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const [[p], payCfg] = await Promise.all([
    db.select().from(payments).where(and(eq(payments.providerOrderId, id), eq(payments.userId, user.id))).limit(1),
    getSetting("payments"),
  ]);
  if (!p) notFound();

  let back = "/account";
  let orderCode = p.providerOrderId ?? String(p.refId);
  if (p.refType === "order") {
    const [o] = await db.select({ code: orders.code }).from(orders).where(eq(orders.id, p.refId)).limit(1);
    orderCode = o?.code ?? orderCode;
    back = `/account/orders/${orderCode}?placed=1`;
  } else if (p.refType === "lab_booking") {
    const [b] = await db.select({ code: labBookings.code }).from(labBookings).where(eq(labBookings.id, p.refId)).limit(1);
    orderCode = b?.code ?? orderCode;
    back = `/account/lab-bookings?booked=${orderCode}`;
  }

  const provider = (p.provider === "razorpay" || p.provider === "upi_direct" ? p.provider : "mock") as "mock" | "upi_direct" | "razorpay";
  const upiId = provider === "mock" ? (payCfg.upiId.trim() || "nearwell-demo@upi") : payCfg.upiId.trim();
  const upiName = payCfg.upiName.trim() || process.env.NEXT_PUBLIC_BRAND_NAME || "Nearwell";
  const upiUri = upiId ? buildUpiUri({ upiId, upiName, amount: p.amount, note: `Order ${orderCode}` }) : null;
  const qrDataUrl = upiUri && (provider === "upi_direct" || provider === "mock")
    ? await QRCode.toDataURL(upiUri, { width: 240, margin: 1, errorCorrectionLevel: "M" })
    : null;
  const existingUtr = p.providerPaymentId?.startsWith("UTR:") ? p.providerPaymentId.slice(4) : null;

  return (
    <div className="mx-auto max-w-md py-4">
      <Card className="rounded-3xl p-5 shadow-sm">
        {p.status === "paid" ? (
          <div className="space-y-3 py-6 text-center">
            <CheckCircle2 className="mx-auto size-12 text-brand-600" />
            <h1 className="text-xl font-extrabold">Payment received</h1>
            <p className="text-sm text-ink-3">Order #{orderCode} is confirmed and paid.</p>
            <Link href={back} className="inline-flex h-11 items-center justify-center rounded-xl bg-brand-600 px-6 text-sm font-bold text-white hover:bg-brand-700">
              View order
            </Link>
          </div>
        ) : (
          <UpiPayPanel
            provider={provider}
            providerOrderId={id}
            amount={p.amount}
            orderCode={orderCode}
            back={back}
            qrDataUrl={qrDataUrl}
            upiUri={upiUri}
            upiId={upiId}
            upiName={upiName}
            existingUtr={existingUtr}
            razorpayKeyId={provider === "razorpay" ? (process.env.RAZORPAY_KEY_ID ?? null) : null}
          />
        )}
      </Card>
    </div>
  );
}
