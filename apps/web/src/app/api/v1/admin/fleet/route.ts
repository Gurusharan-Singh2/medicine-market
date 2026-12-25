import { route } from "@/lib/api";
import { db, deliveryAssignments, deliveryPartners, orders } from "@medical/database";
import { and, eq, gt, inArray } from "drizzle-orm";

export const GET = route({ roles: ["admin", "support"], permission: "orders.view_all" }, async () => {
  const partners = await db.select({ id: deliveryPartners.id, name: deliveryPartners.name, lat: deliveryPartners.lastLat, lng: deliveryPartners.lastLng, seen: deliveryPartners.lastSeenAt, online: deliveryPartners.online }).from(deliveryPartners).where(and(eq(deliveryPartners.online, true), gt(deliveryPartners.lastSeenAt, new Date(Date.now() - 60 * 60_000))));
  const active = await db.select({ partnerId: deliveryAssignments.partnerId, code: orders.code, status: orders.status }).from(deliveryAssignments).innerJoin(orders, eq(orders.id, deliveryAssignments.orderId)).where(eq(deliveryAssignments.status, "accepted"));
  const live = await db.select({ id: orders.id }).from(orders).where(inArray(orders.status, ["awaiting_vendor", "vendor_accepted", "preparing", "ready_for_pickup", "searching_partner", "partner_assigned", "going_to_pickup", "arrived_at_pharmacy", "picked_up", "out_for_delivery", "arrived_at_customer"]));
  return { partners: partners.map((p) => ({ ...p, lat: Number(p.lat), lng: Number(p.lng), job: active.find((a) => a.partnerId === p.id) ?? null })), liveOrders: live.length };
});
