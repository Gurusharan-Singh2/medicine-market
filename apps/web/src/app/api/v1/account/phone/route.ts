import { route } from "@/lib/api";
import { audit, badRequest, conflict, normalisePhone, numericCode, otpEchoEnabled, rateLimit, sha256, tooMany } from "@medical/core";
import { phone as phoneSchema } from "@medical/validation";
import { db, otpCodes, users } from "@medical/database";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";

/** Step 1: send an OTP to the NEW number. Step 2 (with code): verify and switch. */
export const POST = route({ auth: true, body: z.object({ phone: phoneSchema, code: z.string().regex(/^\d{6}$/).optional() }) }, async ({ user, body, ip }) => {
  const phone = normalisePhone(body.phone);
  const [dup] = await db.select({ id: users.id }).from(users).where(eq(users.phone, phone)).limit(1);
  if (dup && dup.id !== user!.id) throw conflict("This number is linked to another account");
  const target = `${user!.id}:${phone}`;
  if (!body.code) {
    if (!(await rateLimit(`phonechg:${user!.id}`, 5, 600))) throw tooMany();
    const code = numericCode(6);
    await db.insert(otpCodes).values({ target, purpose: "phone_change", codeHash: sha256(`${target}:${code}`), expiresAt: new Date(Date.now() + 5 * 60_000) });
    console.info(`[sms:mock] phone-change OTP for ••••${phone.slice(-3)}: ${otpEchoEnabled() ? code : "******"}`);
    return { sent: true, devCode: otpEchoEnabled() ? code : undefined };
  }
  const [row] = await db.select().from(otpCodes).where(and(eq(otpCodes.target, target), eq(otpCodes.purpose, "phone_change"), isNull(otpCodes.consumedAt), gt(otpCodes.expiresAt, new Date()))).orderBy(desc(otpCodes.id)).limit(1);
  if (!row || row.attempts >= 5) throw badRequest("Code expired. Request a new one.");
  if (row.codeHash !== sha256(`${target}:${body.code}`)) {
    await db.update(otpCodes).set({ attempts: row.attempts + 1 }).where(eq(otpCodes.id, row.id));
    throw badRequest("Incorrect code");
  }
  await db.update(otpCodes).set({ consumedAt: new Date() }).where(eq(otpCodes.id, row.id));
  await db.update(users).set({ phone }).where(eq(users.id, user!.id));
  await audit({ id: user!.id, role: user!.role }, "account.phone_changed", "user", user!.id, undefined, ip);
  return { ok: true, phone };
});
