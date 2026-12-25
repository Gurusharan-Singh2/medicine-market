import { customerProfiles, db, otpCodes, sessions, users, type Role } from "@medical/database";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { hashPassword, numericCode, randomToken, sha256, verifyPassword, verifyTotp } from "./crypto";
import { badRequest, forbidden, tooMany, unauthorized } from "./errors";
import { rateLimit } from "./redis";
import { audit } from "./audit";

export interface SessionUser {
  id: number;
  role: Role;
  name: string | null;
  phone: string | null;
  email: string | null;
}

const OTP_TTL_MIN = 5;
const STAFF_ROLES: Role[] = ["admin", "support"];

export function otpEchoEnabled() {
  return process.env.NODE_ENV !== "production" || process.env.OTP_DEV_ECHO === "true";
}

export function normalisePhone(p: string): string {
  const digits = p.replace(/\D/g, "");
  return digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
}

/** Sends a login OTP. With the mock SMS provider the code is logged; in development it is also returned. */
export async function requestOtp(rawTarget: string, ip: string): Promise<{ sent: true; devCode?: string }> {
  const target = rawTarget.includes("@") ? rawTarget.trim().toLowerCase() : normalisePhone(rawTarget);
  if (!(await rateLimit(`otp:t:${target}`, 5, 600)) || !(await rateLimit(`otp:ip:${ip}`, 30, 600))) throw tooMany();
  const code = numericCode(6);
  await db.insert(otpCodes).values({ target, purpose: "login", codeHash: sha256(`${target}:${code}`), expiresAt: new Date(Date.now() + OTP_TTL_MIN * 60_000) });
  console.info(`[sms:mock] OTP for ${target.replace(/.(?=.{3})/g, "•")}: ${otpEchoEnabled() ? code : "******"}`);
  return otpEchoEnabled() ? { sent: true, devCode: code } : { sent: true };
}

export async function verifyOtp(rawTarget: string, code: string, ip: string): Promise<SessionUser> {
  const target = rawTarget.includes("@") ? rawTarget.trim().toLowerCase() : normalisePhone(rawTarget);
  if (!(await rateLimit(`otpv:${target}`, 10, 600))) throw tooMany();
  const [row] = await db
    .select()
    .from(otpCodes)
    .where(and(eq(otpCodes.target, target), eq(otpCodes.purpose, "login"), isNull(otpCodes.consumedAt), gt(otpCodes.expiresAt, new Date())))
    .orderBy(desc(otpCodes.id))
    .limit(1);
  if (!row || row.attempts >= 5) throw badRequest("Code expired. Please request a new one.");
  if (row.codeHash !== sha256(`${target}:${code}`)) {
    await db.update(otpCodes).set({ attempts: row.attempts + 1 }).where(eq(otpCodes.id, row.id));
    throw badRequest("Incorrect code");
  }
  await db.update(otpCodes).set({ consumedAt: new Date() }).where(eq(otpCodes.id, row.id));

  const isEmail = target.includes("@");
  const [existing] = await db.select().from(users).where(isEmail ? eq(users.email, target) : eq(users.phone, target)).limit(1);
  let user = existing;
  if (!user) {
    const [res] = await db.insert(users).values({ role: "customer", phone: isEmail ? null : target, email: isEmail ? target : null, dataConsentAt: new Date() });
    await db.insert(customerProfiles).values({ userId: res.insertId });
    [user] = await db.select().from(users).where(eq(users.id, res.insertId)).limit(1);
  }
  if (!user || user.status === "suspended" || user.status === "deleted") throw forbidden("This account is not active");
  if (STAFF_ROLES.includes(user.role)) throw forbidden("Staff accounts must sign in with email, password and 2FA");
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  await audit({ id: user.id, role: user.role }, "auth.otp_login", "user", user.id, undefined, ip);
  return { id: user.id, role: user.role, name: user.name, phone: user.phone, email: user.email };
}

export async function passwordLogin(email: string, password: string, totpCode: string | undefined, ip: string): Promise<SessionUser | { needsTotp: true }> {
  const e = email.trim().toLowerCase();
  if (!(await rateLimit(`pw:${e}`, 10, 900)) || !(await rateLimit(`pw:ip:${ip}`, 200, 900))) throw tooMany();
  const [user] = await db.select().from(users).where(eq(users.email, e)).limit(1);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    await audit(null, "auth.login_failed", "user", user?.id ?? null, { email: e }, ip);
    throw unauthorized("Incorrect email or password");
  }
  if (user.status !== "active") throw forbidden("This account is not active");
  if (user.totpSecret) {
    if (!totpCode) return { needsTotp: true };
    if (!verifyTotp(user.totpSecret, totpCode.replace(/\s/g, ""))) throw unauthorized("Incorrect two-factor code");
  } else if (user.role === "admin" && process.env.NODE_ENV === "production") {
    throw forbidden("Two-factor authentication must be configured for admin accounts");
  }
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  await audit({ id: user.id, role: user.role }, "auth.password_login", "user", user.id, undefined, ip);
  return { id: user.id, role: user.role, name: user.name, phone: user.phone, email: user.email };
}

export async function createSession(user: SessionUser, ua: string | null, ip: string | null): Promise<{ token: string; expiresAt: Date }> {
  const token = randomToken(32);
  const hours = STAFF_ROLES.includes(user.role) ? 12 : 24 * 30;
  const expiresAt = new Date(Date.now() + hours * 3600_000);
  await db.insert(sessions).values({ id: sha256(token), userId: user.id, userAgent: ua?.slice(0, 255) ?? null, ip, expiresAt });
  return { token, expiresAt };
}

export async function getSessionUser(token: string | undefined | null): Promise<SessionUser | null> {
  if (!token || token.length < 20) return null;
  const rows = await db
    .select({ id: users.id, role: users.role, name: users.name, phone: users.phone, email: users.email, status: users.status, exp: sessions.expiresAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, sha256(token)))
    .limit(1);
  const r = rows[0];
  if (!r || r.exp < new Date() || r.status === "suspended" || r.status === "deleted") return null;
  return { id: r.id, role: r.role, name: r.name, phone: r.phone, email: r.email };
}

export async function destroySession(token: string) {
  await db.delete(sessions).where(eq(sessions.id, sha256(token)));
}

export async function createStaffUser(role: Role, email: string, password: string, name: string, phone?: string) {
  const [res] = await db.insert(users).values({ role, email: email.toLowerCase(), passwordHash: hashPassword(password), name, phone: phone ?? null });
  return res.insertId;
}
