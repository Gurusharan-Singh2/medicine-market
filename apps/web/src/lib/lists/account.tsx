"use server";
import type { Chunk } from "@/components/client/infinite-list";
import { DeleteRx } from "@/app/(shop)/account/prescriptions/delete-rx";
import { ReorderButton } from "@/app/(shop)/account/orders/reorder-button";
import { ProductCard, ProductThumb } from "@/components/shop/product-card";
import { Badge, Card, statusTone } from "@/components/ui";
import { getLocation, servingVendorIds } from "@/lib/location";
import { requireUser } from "@/lib/session";
import { fmtDate, inr, statusLabel } from "@/lib/utils";
import { listProducts } from "@medical/core";
import { db, doctorAppointments, doctors, labBookings, laboratories, labReports, labTests, notifications, orderItems, orders, prescriptions, products, wishlist } from "@medical/database";
import { and, desc, eq, inArray, lt } from "drizzle-orm";
import { Check, ChevronRight, Clock, X } from "lucide-react";
import Link from "next/link";
import { z } from "zod";

/*
 * Lists of the customer's account, newest first, one batch at a time. These are server actions: each one reads only
 * the rows of the signed-in customer. The cursor is the id of the last row shown (0 = from the start).
 */
const cursor = z.number().int().min(0);

/** Rows are read with one extra, which only tells whether there is another batch. */
const nextId = (rows: { id: number }[], size: number) => (rows.length > size ? rows[size - 1]!.id : null);

function headline(o: { status: string; createdAt: Date; deliveredAt: Date | null; etaMins: number | null }) {
  if (o.status === "delivered" && o.deliveredAt) {
    const m = Math.max(1, Math.round((o.deliveredAt.getTime() - o.createdAt.getTime()) / 60000));
    return `Arrived in ${m} minute${m === 1 ? "" : "s"}`;
  }
  if (o.status === "cancelled") return "Order cancelled";
  if (o.status === "returned_to_vendor") return "Returned to pharmacy";
  if (o.status === "rx_review") return "Prescription under review";
  if (o.status === "pending_payment") return "Payment pending";
  if (["picked_up", "out_for_delivery", "arrived_at_customer"].includes(o.status)) return "On the way";
  return statusLabel(o.status);
}

const ORDERS = 10;

export async function loadOrders(before: number): Promise<Chunk> {
  const at = cursor.parse(before);
  const u = await requireUser({ next: "/account/orders" });
  const all = await db.select().from(orders).where(and(eq(orders.userId, u.id), at ? lt(orders.id, at) : undefined)).orderBy(desc(orders.id)).limit(ORDERS + 1);
  const rows = all.slice(0, ORDERS);
  const items = rows.length ? await db.select({ orderId: orderItems.orderId, name: orderItems.name, qty: orderItems.qty, form: products.form, slug: products.slug, imageUrl: products.imageUrl }).from(orderItems).innerJoin(products, eq(products.id, orderItems.productId)).where(inArray(orderItems.orderId, rows.map((r) => r.id))) : [];
  return {
    next: nextId(all, ORDERS),
    items: rows.map((o) => {
      const its = items.filter((i) => i.orderId === o.id);
      const done = o.status === "delivered";
      const bad = ["cancelled", "returned_to_vendor", "delivery_failed"].includes(o.status);
      const Icon = done ? Check : bad ? X : Clock;
      return {
        id: o.id,
        node: (
          <Card className="overflow-hidden">
            <Link href={`/account/orders/${o.code}`} className="flex items-center gap-3 border-b border-line p-4 hover:bg-bg-2/60">
              <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${done ? "bg-brand-50 text-brand-600" : bad ? "bg-danger-bg text-danger" : "bg-warn-bg text-warn"}`}><Icon className="size-5 stroke-[2.5]" /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold sm:text-lg">{headline(o)}</span>
                <span className="block text-sm text-ink-3">{inr(o.total)} • {fmtDate(o.createdAt)} • #{o.code}</span>
              </span>
              <ChevronRight className="size-5 text-ink-3" />
            </Link>
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="no-scrollbar flex gap-2 overflow-x-auto">
                {its.slice(0, 5).map((i, k) => (
                  <div key={k} className="relative w-16 shrink-0 rounded-xl border border-line bg-white p-1" title={`${i.qty} × ${i.name}`}>
                    <ProductThumb name={i.name} form={i.form} imageUrl={i.imageUrl} className="h-14" />
                    {i.qty > 1 && <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-ink text-[10px] font-bold text-white">{i.qty}</span>}
                  </div>
                ))}
                {its.length > 5 && <span className="grid w-16 place-items-center rounded-xl border border-line text-sm font-semibold text-ink-3">+{its.length - 5}</span>}
              </div>
              <div className="flex gap-2">
                {(done || bad) && <ReorderButton code={o.code} />}
                <Link href={`/account/orders/${o.code}#help`} className="rounded-[10px] px-3 py-2 text-sm font-semibold text-ink-2 hover:bg-bg-2">Get help</Link>
              </div>
            </div>
          </Card>
        ),
      };
    }),
  };
}

const NOTES = 20;

export async function loadNotifications(before: number): Promise<Chunk> {
  const at = cursor.parse(before);
  const u = await requireUser({ next: "/account/notifications" });
  const rows = await db.select().from(notifications).where(and(eq(notifications.userId, u.id), eq(notifications.channel, "in_app"), at ? lt(notifications.id, at) : undefined)).orderBy(desc(notifications.id)).limit(NOTES + 1);
  return {
    next: nextId(rows, NOTES),
    items: rows.slice(0, NOTES).map((n) => ({
      id: n.id,
      node: (
        <Card className="p-3 text-sm">
          {n.link ? <Link href={n.link} className="font-semibold">{n.title}</Link> : <b>{n.title}</b>}
          <div className="text-ink-2">{n.body}</div>
          <div className="text-xs text-ink-3">{fmtDate(n.createdAt)}</div>
        </Card>
      ),
    })),
  };
}

const BOOKINGS = 10;

export async function loadLabBookings(before: number): Promise<Chunk> {
  const at = cursor.parse(before);
  const u = await requireUser({ next: "/account/lab-bookings" });
  const rows = await db
    .select({ id: labBookings.id, b: labBookings, test: labTests.name, lab: laboratories.name, reportId: labReports.id })
    .from(labBookings)
    .innerJoin(labTests, eq(labTests.id, labBookings.testId))
    .innerJoin(laboratories, eq(laboratories.id, labBookings.labId))
    .leftJoin(labReports, eq(labReports.bookingId, labBookings.id))
    .where(and(eq(labBookings.userId, u.id), at ? lt(labBookings.id, at) : undefined))
    .orderBy(desc(labBookings.id))
    .limit(BOOKINGS + 1);
  return {
    next: nextId(rows, BOOKINGS),
    items: rows.slice(0, BOOKINGS).map(({ b, test, lab, reportId }) => ({
      id: b.id,
      node: (
        <Card className="p-4 text-sm">
          <div className="flex items-center justify-between"><b>{test}</b><Badge tone={statusTone(b.status)}>{statusLabel(b.status)}</Badge></div>
          <div className="text-ink-2">{lab} · {b.mode === "home" ? "Home collection" : "Lab visit"} · {b.slotDate} {b.slotTime}</div>
          <div className="text-xs text-ink-3">Patient: {b.patientName} ({b.patientAge}) · {inr(b.amount)} · {statusLabel(b.paymentStatus)} · #{b.code}</div>
          {reportId && <a className="mt-2 inline-block font-semibold text-brand-600" href={`/api/v1/files/lab-report/${reportId}`} target="_blank">Download report</a>}
        </Card>
      ),
    })),
  };
}

export async function loadAppointments(before: number): Promise<Chunk> {
  const at = cursor.parse(before);
  const u = await requireUser({ next: "/account/appointments" });
  const rows = await db
    .select({ id: doctorAppointments.id, a: doctorAppointments, doctor: doctors.name, clinic: doctors.clinicName, phone: doctors.clinicPhone })
    .from(doctorAppointments)
    .innerJoin(doctors, eq(doctors.id, doctorAppointments.doctorId))
    .where(and(eq(doctorAppointments.userId, u.id), at ? lt(doctorAppointments.id, at) : undefined))
    .orderBy(desc(doctorAppointments.id))
    .limit(BOOKINGS + 1);
  return {
    next: nextId(rows, BOOKINGS),
    items: rows.slice(0, BOOKINGS).map(({ a, doctor, clinic, phone }) => ({
      id: a.id,
      node: (
        <Card className="p-4 text-sm">
          <div className="flex items-center justify-between"><b>{doctor}</b><Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge></div>
          <div className="text-ink-2">{clinic} · {a.date} at {a.time}</div>
          <div className="text-xs text-ink-3">Patient: {a.patientName} · Fee {inr(a.fee)} payable at clinic · Clinic {phone ?? "—"} · #{a.code}</div>
        </Card>
      ),
    })),
  };
}

const RX = 12;

export async function loadPrescriptions(before: number): Promise<Chunk> {
  const at = cursor.parse(before);
  const u = await requireUser({ next: "/account/prescriptions" });
  const all = await db.select().from(prescriptions).where(and(eq(prescriptions.userId, u.id), at ? lt(prescriptions.id, at) : undefined)).orderBy(desc(prescriptions.id)).limit(RX + 1);
  const rows = all.slice(0, RX);
  const linked = rows.length ? await db.select({ rx: orders.prescriptionId, code: orders.code }).from(orders).where(inArray(orders.prescriptionId, rows.map((r) => r.id))) : [];
  return {
    next: nextId(all, RX),
    items: rows.map((r) => {
      const orderCodes = linked.filter((l) => l.rx === r.id).map((l) => l.code);
      const isImage = r.mime.startsWith("image/");
      return {
        id: r.id,
        node: (
            <article data-rx className="group">
              <div className="relative overflow-hidden rounded-card border border-line bg-white shadow-card">
                <a href={`/api/v1/files/prescription/${r.id}`} target="_blank" className="block aspect-[4/3] bg-bg-2" aria-label="Open prescription">
                  {isImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/v1/files/prescription/${r.id}`} alt="Prescription preview" className="size-full object-cover object-top" loading="lazy" />
                  ) : (
                    <span className="grid size-full place-items-center">
                      <span className="flex flex-col items-center gap-2 text-ink-3"><span className="grid size-16 place-items-center rounded-2xl bg-warn-bg text-2xl font-extrabold text-warn">Rx</span><span className="text-xs font-semibold">PDF · tap to open</span></span>
                    </span>
                  )}
                </a>
                <span className="absolute left-3 top-3"><Badge tone={statusTone(r.status)}>{statusLabel(r.status)}</Badge></span>
                {!orderCodes.length && <DeleteRx id={r.id} />}
              </div>
              <div className="mt-2 px-1">
                <div className="font-bold">{r.patientName ?? "Prescription"}</div>
                <div className="text-sm text-ink-3">Uploaded on {fmtDate(r.createdAt, false)}{r.doctorName ? ` · ${r.doctorName}` : ""}</div>
                {r.reviewReason && <div className="mt-1 text-xs text-warn">Pharmacist note: {r.reviewReason}</div>}
                {orderCodes.length > 0 && <div className="mt-1 text-xs text-ink-3">Used for order {orderCodes.map((c) => `#${c}`).join(", ")}</div>}
              </div>
            </article>
        ),
      };
    }),
  };
}

/** `page` starts at 1. */
export async function loadWishlist(page: number): Promise<Chunk> {
  const at = Math.max(1, cursor.parse(page));
  const u = await requireUser({ next: "/account/wishlist" });
  const ids = (await db.select({ id: wishlist.productId }).from(wishlist).where(eq(wishlist.userId, u.id))).map((r) => r.id);
  if (!ids.length) return { items: [], next: null };
  const res = await listProducts({ ids, page: at, pageSize: 20, vendorIds: await servingVendorIds(await getLocation()) });
  return { items: res.items.map((p) => ({ id: p.id, node: <ProductCard p={p} /> })), next: at * res.pageSize < res.total ? at + 1 : null };
}
