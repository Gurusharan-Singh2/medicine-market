import { route } from "@/lib/api";
import { hmac } from "@medical/core";
import { db, deliveryPartners, orders, vendors } from "@medical/database";
import { and, eq } from "drizzle-orm";

/** Short-lived signed token listing the Socket.IO rooms this user may join (verified by the realtime service). */
export const GET = route({ auth: true }, async ({ user, req }) => {
  const rooms = [`user:${user!.id}`];
  const orderCode = new URL(req.url).searchParams.get("order");
  if (orderCode) {
    const [o] = await db.select({ id: orders.id }).from(orders).where(and(eq(orders.code, orderCode), eq(orders.userId, user!.id))).limit(1);
    if (o) rooms.push(`order:${o.id}`);
  }
  if (user!.role === "vendor") {
    const [v] = await db.select({ id: vendors.id }).from(vendors).where(eq(vendors.userId, user!.id)).limit(1);
    if (v) rooms.push(`vendor:${v.id}`);
  }
  if (user!.role === "delivery") {
    const [p] = await db.select({ id: deliveryPartners.id }).from(deliveryPartners).where(eq(deliveryPartners.userId, user!.id)).limit(1);
    if (p) rooms.push(`partner:${p.id}`);
  }
  if (user!.role === "admin" || user!.role === "support") rooms.push("admin");
  const payload = Buffer.from(JSON.stringify({ uid: user!.id, rooms, exp: Date.now() + 10 * 60_000 })).toString("base64url");
  const sig = hmac(process.env.REALTIME_SECRET ?? "dev-realtime-secret", payload);
  return { token: `${payload}.${sig}`, url: process.env.NEXT_PUBLIC_REALTIME_URL ?? "http://localhost:3101" };
});
