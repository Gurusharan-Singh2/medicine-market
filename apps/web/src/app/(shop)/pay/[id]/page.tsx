import { requireUser } from "@/lib/session";
import { inr } from "@/lib/utils";
import { db, labBookings, orders, payments } from "@medical/database";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { PayButtons } from "./pay-buttons";
import { Card } from "@/components/ui";
import { ShieldCheck } from "lucide-react";

export const metadata = { title: "Payment", robots: { index: false } };

export default async function Pay({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const [p] = await db.select().from(payments).where(and(eq(payments.providerOrderId, id), eq(payments.userId, user.id))).limit(1);
  if (!p) notFound();
  let back = "/account";
  if (p.refType === "order") {
    const [o] = await db.select({ code: orders.code }).from(orders).where(eq(orders.id, p.refId)).limit(1);
    back = `/account/orders/${o?.code}?placed=1`;
  } else if (p.refType === "lab_booking") {
    const [b] = await db.select({ code: labBookings.code }).from(labBookings).where(eq(labBookings.id, p.refId)).limit(1);
    back = `/account/lab-bookings?booked=${b?.code}`;
  }
  return (
    <div className="mx-auto max-w-md space-y-4">
      <Card className="p-5 text-center">
        <div className="mx-auto mb-2 w-fit rounded-full bg-warn-bg px-3 py-1 text-xs font-bold text-warn">SANDBOX PAYMENT — no real money moves</div>
        <h1 className="text-lg font-bold">Pay {inr(p.amount)}</h1>
        <p className="text-sm text-ink-3">Method: {p.method.toUpperCase()} · Ref {p.providerOrderId}</p>
        {p.status === "paid" ? <p className="mt-4 font-semibold text-brand-600">Already paid.</p> : <PayButtons providerOrderId={id} back={back} />}
        <p className="mt-4 flex items-center justify-center gap-1 text-xs text-ink-3"><ShieldCheck className="size-3.5" /> With a live gateway (Razorpay) this page is replaced by the provider&apos;s hosted checkout.</p>
      </Card>
    </div>
  );
}
