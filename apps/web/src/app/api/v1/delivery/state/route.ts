import { route } from "@/lib/api";
import { expireStaleOffers, forbidden, partnerEarningsSummary, partnerMissed, partnerOffer } from "@medical/core";
import { db, deliveryAssignments, deliveryEarnings, deliveryPartners, orders, vendors } from "@medical/database";
import { and, desc, eq } from "drizzle-orm";

/**
 * Everything the partner app needs. The active delivery exposes only what's needed to deliver:
 * pickup pharmacy, drop address, recipient first name and phone, and the cash to collect.
 * The phone number is there only while the delivery runs, never in a request that is not accepted yet.
 * Medicines, prescriptions and other medical details are never sent to partners.
 */
export const GET = route({ roles: ["delivery"] }, async ({ user }) => {
  await expireStaleOffers().catch(() => {});
  const [p] = await db.select().from(deliveryPartners).where(eq(deliveryPartners.userId, user!.id)).limit(1);
  if (!p) throw forbidden();
  const [a] = await db
    .select({ id: deliveryAssignments.id, orderId: orders.id, code: orders.code, status: orders.status, address: orders.addressSnapshot, lat: orders.deliveryLat, lng: orders.deliveryLng, paymentMethod: orders.paymentMethod, total: orders.total, vendorName: vendors.businessName, vendorAddress: vendors.address, vendorPhone: vendors.phone, vLat: vendors.lat, vLng: vendors.lng, earnings: deliveryAssignments.earningsEstimate, pickupKm: deliveryAssignments.pickupKm, dropKm: deliveryAssignments.dropKm, aStatus: deliveryAssignments.status, arrivedPickupAt: deliveryAssignments.arrivedPickupAt })
    .from(deliveryAssignments)
    .innerJoin(orders, eq(orders.id, deliveryAssignments.orderId))
    .innerJoin(vendors, eq(vendors.id, orders.vendorId))
    .where(and(eq(deliveryAssignments.partnerId, p.id), eq(deliveryAssignments.status, "accepted")))
    .limit(1);
  const [failed] = a ? [] : await db.select({ orderId: deliveryAssignments.orderId, code: orders.code }).from(deliveryAssignments).innerJoin(orders, eq(orders.id, deliveryAssignments.orderId)).where(and(eq(deliveryAssignments.partnerId, p.id), eq(deliveryAssignments.status, "failed"), eq(orders.status, "delivery_failed"))).limit(1);
  const addr = (a?.address ?? {}) as Record<string, string>;
  const history = await db.select({ id: deliveryEarnings.id, orderId: deliveryEarnings.orderId, kind: deliveryEarnings.kind, amount: deliveryEarnings.amount, tip: deliveryEarnings.tip, status: deliveryEarnings.status, createdAt: deliveryEarnings.createdAt, breakdown: deliveryEarnings.breakdown }).from(deliveryEarnings).where(eq(deliveryEarnings.partnerId, p.id)).orderBy(desc(deliveryEarnings.id)).limit(20);
  return {
    partner: { id: p.id, name: p.name, online: p.online, kycStatus: p.kycStatus, rating: p.rating, vehicleType: p.vehicleType, lat: p.lastLat ? Number(p.lastLat) : null, lng: p.lastLng ? Number(p.lastLng) : null },
    offer: await partnerOffer(user!.id),
    missed: await partnerMissed(user!.id),
    active: a
      ? {
          assignmentId: a.id, orderId: a.orderId, code: a.code, status: a.status, earnings: a.earnings, pickupKm: a.pickupKm, dropKm: a.dropKm, arrivedAtPharmacy: !!a.arrivedPickupAt,
          pickup: { name: a.vendorName, address: a.vendorAddress, phone: a.vendorPhone, lat: Number(a.vLat), lng: Number(a.vLng) },
          drop: { name: (addr.recipientName ?? "").split(" ")[0], address: [addr.line1, addr.line2, addr.landmark, addr.city, addr.pincode].filter(Boolean).join(", "), instructions: addr.instructions ?? null, phone: addr.phone ?? null, lat: Number(a.lat), lng: Number(a.lng) },
          collect: a.paymentMethod === "cod" ? a.total : "0.00",
        }
      : null,
    failed: failed ?? null,
    earnings: await partnerEarningsSummary(p.id),
    history,
  };
});
