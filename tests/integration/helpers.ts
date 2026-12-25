import { addresses, customerProfiles, db, deliveryAssignments, deliveryPartners, orders, prescriptions, products, users, vendorAssignments, vendorInventory, vendors } from "../../packages/database/src";
import { and, eq, sql } from "drizzle-orm";

export { db };

export async function makeCustomer(lat = 26.852, lng = 80.947) {
  const phone = `98${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
  const [u] = await db.insert(users).values({ role: "customer", name: "Test Customer", phone });
  await db.insert(customerProfiles).values({ userId: u.insertId });
  const [a] = await db.insert(addresses).values({ userId: u.insertId, recipientName: "Test Customer", phone, line1: "Test street", city: "Lucknow", pincode: "226001", lat: String(lat), lng: String(lng) });
  return { userId: u.insertId, addressId: a.insertId };
}

/** OTC products stocked by the first two (24×7) Hazratganj/Gomti pharmacies, priced so orders meet the minimum value. */
export async function otcProducts(n = 2) {
  const rows = await db
    .select({ id: products.id })
    .from(products)
    .innerJoin(vendorInventory, eq(vendorInventory.productId, products.id))
    .where(and(eq(products.rxRequired, false), eq(products.restricted, false), eq(vendorInventory.vendorId, 1), sql`${vendorInventory.price} >= 120`, sql`${vendorInventory.stock} - ${vendorInventory.reserved} > 5`))
    .limit(n);
  return rows.map((r) => r.id);
}

export async function rxProduct() {
  const [r] = await db.select({ id: products.id }).from(products).innerJoin(vendorInventory, eq(vendorInventory.productId, products.id)).where(and(eq(products.rxRequired, true), eq(products.restricted, false), eq(vendorInventory.vendorId, 1), sql`${vendorInventory.price} >= 100`)).limit(1);
  return r!.id;
}

export async function openVendorOffer(orderId: number) {
  const [r] = await db.select({ id: vendorAssignments.id, vendorId: vendorAssignments.vendorId, userId: vendors.userId }).from(vendorAssignments).innerJoin(vendors, eq(vendors.id, vendorAssignments.vendorId)).where(and(eq(vendorAssignments.orderId, orderId), eq(vendorAssignments.status, "offered"))).limit(1);
  return r;
}

export async function openDeliveryOffer(orderId: number) {
  const [r] = await db.select({ id: deliveryAssignments.id, partnerId: deliveryAssignments.partnerId, userId: deliveryPartners.userId }).from(deliveryAssignments).innerJoin(deliveryPartners, eq(deliveryPartners.id, deliveryAssignments.partnerId)).where(and(eq(deliveryAssignments.orderId, orderId), eq(deliveryAssignments.status, "offered"))).limit(1);
  return r;
}

export async function order(id: number) {
  const [o] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  return o!;
}

export async function inventory(vendorId: number, productId: number) {
  const [i] = await db.select().from(vendorInventory).where(and(eq(vendorInventory.vendorId, vendorId), eq(vendorInventory.productId, productId))).limit(1);
  return i!;
}

export async function uploadRx(userId: number) {
  const [r] = await db.insert(prescriptions).values({ userId, storageKey: "prescriptions/2026/01/test.pdf", mime: "application/pdf" });
  return r.insertId;
}

/** Make sure plenty of partners are online near the vendors. */
export async function partnersOnline() {
  await db.update(deliveryPartners).set({ online: true, lastSeenAt: new Date() }).where(eq(deliveryPartners.kycStatus, "approved"));
}
