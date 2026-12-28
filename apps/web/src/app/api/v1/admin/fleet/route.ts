import { route } from "@/lib/api";
import { liveRiders } from "@medical/core";
import { db, deliveryAssignments, orders } from "@medical/database";
import { eq, inArray } from "drizzle-orm";

export const GET = route({ roles: ["admin", "support"], permission: "orders.view_all" }, async () => {
  const partners = await liveRiders();
  const active = await db.select({ partnerId: deliveryAssignments.partnerId, code: orders.code, status: orders.status }).from(deliveryAssignments).innerJoin(orders, eq(orders.id, deliveryAssignments.orderId)).where(eq(deliveryAssignments.status, "accepted"));
  const live = await db.select({ id: orders.id }).from(orders).where(inArray(orders.status, ["awaiting_vendor", "vendor_accepted", "preparing", "ready_for_pickup", "searching_partner", "partner_assigned", "going_to_pickup", "arrived_at_pharmacy", "picked_up", "out_for_delivery", "arrived_at_customer"]));
  return { partners: partners.map((p) => ({ ...p, lat: Number(p.lat), lng: Number(p.lng), job: active.find((a) => a.partnerId === p.id) ?? null })), liveOrders: live.length };
});
