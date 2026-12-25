import { route } from "@/lib/api";
import { db, wishlist } from "@medical/database";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

export const GET = route({ auth: true }, async ({ user }) => ({ items: await db.select({ productId: wishlist.productId }).from(wishlist).where(eq(wishlist.userId, user!.id)) }));
export const POST = route({ auth: true, body: z.object({ productId: z.number().int().positive(), on: z.boolean() }) }, async ({ user, body }) => {
  if (body.on) await db.insert(wishlist).values({ userId: user!.id, productId: body.productId }).onDuplicateKeyUpdate({ set: { productId: body.productId } });
  else await db.delete(wishlist).where(and(eq(wishlist.userId, user!.id), eq(wishlist.productId, body.productId)));
  return { on: body.on };
});
