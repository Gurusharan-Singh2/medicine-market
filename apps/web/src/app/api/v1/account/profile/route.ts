import { route } from "@/lib/api";
import { audit, conflict } from "@medical/core";
import { db, users } from "@medical/database";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";

export const GET = route({ auth: true }, async ({ user }) => {
  const [u] = await db.select({ name: users.name, email: users.email, phone: users.phone, createdAt: users.createdAt, marketingConsent: users.marketingConsent }).from(users).where(eq(users.id, user!.id)).limit(1);
  return { profile: u };
});

/** Name, email and marketing consent. Phone changes go through OTP (/account/phone). */
export const PUT = route({ auth: true, body: z.object({ name: z.string().trim().min(2).max(120).optional(), email: z.string().trim().toLowerCase().email().max(190).optional().or(z.literal("")), marketingConsent: z.boolean().optional() }) }, async ({ user, body, ip }) => {
  if (body.email) {
    const [dup] = await db.select({ id: users.id }).from(users).where(and(eq(users.email, body.email), ne(users.id, user!.id))).limit(1);
    if (dup) throw conflict("This email is already used by another account");
  }
  await db.update(users).set({ ...(body.name !== undefined ? { name: body.name } : {}), ...(body.email !== undefined ? { email: body.email || null } : {}), ...(body.marketingConsent !== undefined ? { marketingConsent: body.marketingConsent } : {}) }).where(eq(users.id, user!.id));
  await audit({ id: user!.id, role: user!.role }, "account.profile_update", "user", user!.id, { fields: Object.keys(body) }, ip);
  return { ok: true };
});
