import { route } from "@/lib/api";
import { expireStaleOffers, forbidden, partyBalance } from "@medical/core";
import { db, inventoryBatches, orderItems, orders, orderStatusHistory, prescriptions, products, vendorAssignments, vendorInventory, vendors } from "@medical/database";
import { and, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";

export const GET = route({ roles: ["vendor"] }, async ({ user }) => {
  await expireStaleOffers().catch(() => {});
  const [v] = await db.select().from(vendors).where(eq(vendors.userId, user!.id)).limit(1);
  if (!v) throw forbidden("Vendor profile not found");
  const today = sql`DATE(CONVERT_TZ(${orders.createdAt}, '+00:00', '+05:30')) = DATE(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+05:30'))`;
  const [stats] = await db
    .select({
      today: sql<number>`SUM(${today})`,
      pending: sql<number>`SUM(${orders.status} = 'awaiting_vendor')`,
      accepted: sql<number>`SUM(${orders.status} = 'vendor_accepted')`,
      preparing: sql<number>`SUM(${orders.status} = 'preparing')`,
      ready: sql<number>`SUM(${orders.status} IN ('ready_for_pickup','searching_partner','partner_assigned','going_to_pickup','arrived_at_pharmacy'))`,
      completed: sql<number>`SUM(${orders.status} = 'delivered')`,
      cancelled: sql<number>`SUM(${orders.status} = 'cancelled')`,
      sales: sql<string>`COALESCE(SUM(CASE WHEN ${orders.status} = 'delivered' THEN ${orders.itemsTotal} END), 0)`,
      commission: sql<string>`COALESCE(SUM(CASE WHEN ${orders.status} = 'delivered' THEN ${orders.commission} END), 0)`,
    })
    .from(orders)
    .where(eq(orders.vendorId, v.id));
  const offers = await db
    .select({ id: vendorAssignments.id, orderId: orders.id, code: orders.code, expiresAt: vendorAssignments.expiresAt, total: orders.itemsTotal, rxRequired: orders.rxRequired, prescriptionId: orders.prescriptionId })
    .from(vendorAssignments)
    .innerJoin(orders, eq(orders.id, vendorAssignments.orderId))
    .where(and(eq(vendorAssignments.vendorId, v.id), eq(vendorAssignments.status, "offered"), gte(vendorAssignments.expiresAt, new Date())));
  const active = await db
    .select({ id: orders.id, code: orders.code, status: orders.status, total: orders.itemsTotal, pickupOtp: orders.pickupOtp, createdAt: orders.createdAt, rxRequired: orders.rxRequired, prescriptionId: orders.prescriptionId, rxStatus: prescriptions.status, ready: sql<number>`EXISTS (SELECT 1 FROM ${orderStatusHistory} h WHERE h.order_id = ${orders.id} AND h.status = 'ready_for_pickup')` })
    .from(orders)
    .leftJoin(prescriptions, eq(prescriptions.id, orders.prescriptionId))
    .where(and(eq(orders.vendorId, v.id), inArray(orders.status, ["rx_review", "vendor_accepted", "preparing", "ready_for_pickup", "searching_partner", "partner_assigned", "going_to_pickup", "arrived_at_pharmacy"])))
    .orderBy(asc(orders.id));
  const ids = [...offers.map((o) => o.orderId), ...active.map((o) => o.id)];
  const items = ids.length ? await db.select({ orderId: orderItems.orderId, name: orderItems.name, qty: orderItems.qty, rx: orderItems.rxRequired }).from(orderItems).where(inArray(orderItems.orderId, ids)) : [];
  const recent = await db.select({ id: orders.id, code: orders.code, status: orders.status, total: orders.itemsTotal, createdAt: orders.createdAt }).from(orders).where(and(eq(orders.vendorId, v.id), inArray(orders.status, ["delivered", "cancelled", "returned_to_vendor"]))).orderBy(desc(orders.id)).limit(15);
  const lowStock = await db.select({ name: products.name, stock: vendorInventory.stock, reserved: vendorInventory.reserved }).from(vendorInventory).innerJoin(products, eq(products.id, vendorInventory.productId)).where(and(eq(vendorInventory.vendorId, v.id), sql`${vendorInventory.stock} - ${vendorInventory.reserved} <= ${vendorInventory.lowStockAt}`)).limit(20);
  const expiring = await db.select({ name: products.name, batchNo: inventoryBatches.batchNo, expiry: inventoryBatches.expiry, qty: inventoryBatches.qty }).from(inventoryBatches).innerJoin(vendorInventory, eq(vendorInventory.id, inventoryBatches.inventoryId)).innerJoin(products, eq(products.id, vendorInventory.productId)).where(and(eq(vendorInventory.vendorId, v.id), lte(inventoryBatches.expiry, sql`DATE_ADD(CURRENT_DATE, INTERVAL 45 DAY)`), sql`${inventoryBatches.qty} > 0`)).orderBy(asc(inventoryBatches.expiry)).limit(20);
  const sales = Number(stats?.sales ?? 0), comm = Number(stats?.commission ?? 0);
  return {
    vendor: { id: v.id, name: v.businessName, kycStatus: v.kycStatus, acceptingOrders: v.acceptingOrders },
    stats: { ...Object.fromEntries(Object.entries(stats ?? {}).map(([k, x]) => [k, Number(x ?? 0)])), net: (sales - comm).toFixed(2), pendingSettlement: await partyBalance("vendor_payable", "vendor", v.id) },
    offers: offers.map((o) => ({ ...o, items: items.filter((i) => i.orderId === o.orderId) })),
    active: active.map((o) => ({ ...o, items: items.filter((i) => i.orderId === o.id) })),
    recent,
    lowStock,
    expiring,
  };
});
