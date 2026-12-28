import { getLocation, selectedAddressId } from "@/lib/location";
import { requireUser } from "@/lib/session";
import { addresses, db, prescriptions } from "@medical/database";
import { addressTodo, doctorCallsOpen, getSetting, rxApprovedFor, servedPins, writtenPrescription } from "@medical/core";
import { and, desc, eq, ne } from "drizzle-orm";
import { CheckoutForm } from "./checkout-form";

export const metadata = { title: "Checkout", robots: { index: false } };

export default async function Checkout({ searchParams }: { searchParams: Promise<{ coupon?: string; tip?: string; donate?: string; later?: string }> }) {
  const user = await requireUser({ next: "/checkout" });
  const [addr, rx, loc, sp, pins, payCfg] = await Promise.all([
    db.select().from(addresses).where(eq(addresses.userId, user.id)).orderBy(desc(addresses.isDefault), desc(addresses.id)),
    db.select({ id: prescriptions.id, status: prescriptions.status, createdAt: prescriptions.createdAt, patientName: prescriptions.patientName }).from(prescriptions).where(and(eq(prescriptions.userId, user.id), writtenPrescription, ne(prescriptions.status, "rejected"))).orderBy(desc(prescriptions.id)).limit(10),
    getLocation(),
    searchParams,
    servedPins(),
    getSetting("payments"),
  ]);
  const approvedFor = await rxApprovedFor(rx.map((r) => r.id));
  const active = new Set(pins.map((p) => p.pincode));
  return (
    <CheckoutForm
      addresses={addr.map((a) => ({ ...a, name: a.recipientName, text: `${[a.line1, a.line2, a.city].filter(Boolean).join(", ")} ${a.pincode}`, lat: Number(a.lat), lng: Number(a.lng), deliverable: active.has(a.pincode), todo: addressTodo(a, pins) }))}
      prescriptions={rx.map((r) => ({ id: r.id, status: r.status, approvedFor: [...(approvedFor.get(r.id) ?? [])], label: `${r.patientName ?? "Prescription"}, ${new Date(r.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}` }))}
      selectedId={await selectedAddressId(user.id)}
      doctorCalls={await doctorCallsOpen()}
      sandbox={payCfg.mode === "dev"}
      location={loc}
      coupon={sp.coupon ?? null}
      later={(sp.later ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 50)}
      donate={sp.donate === "1"}
      tip={Math.min(200, Math.max(0, Math.round(Number(sp.tip) || 0)))}
    />
  );
}
