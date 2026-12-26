import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { portalOfPath, safeNext } from "../../apps/web/src/lib/portals";
import * as core from "../../packages/core/src";
import { closeDb, db, users } from "../../packages/database/src";

const email = "portal-rider@test.local", phone = "9811122233", password = "Portal@123";
beforeAll(async () => {
  await db.delete(users).where(eq(users.email, email));
  await db.insert(users).values({ role: "delivery", email, phone, name: "Portal Rider", passwordHash: core.hashPassword(password) });
});
afterAll(async () => {
  await db.delete(users).where(eq(users.email, email));
  await closeDb();
});

describe("one login per portal", () => {
  it("lets a delivery partner in with email or mobile number, only on their own page", async () => {
    expect(await core.passwordLogin(email, password, undefined, "t1", ["delivery"])).toMatchObject({ role: "delivery" });
    expect(await core.passwordLogin("+91 98111 22233", password, undefined, "t1", ["delivery"])).toMatchObject({ role: "delivery" });
    await expect(core.passwordLogin(email, password, undefined, "t1", ["admin", "support"])).rejects.toThrow("delivery partner login page");
  });
  it("does not say which kind of account it is when the password is wrong", async () => {
    await expect(core.passwordLogin(email, "wrong-password", undefined, "t1", ["admin", "support"])).rejects.toThrow("Incorrect login or password");
  });
  it("refuses a partner's number on the customer page", async () => {
    const { devCode } = await core.requestOtp(phone, "t1");
    await expect(core.verifyOtp(phone, devCode!, "t1", ["customer"])).rejects.toThrow("delivery partner login page");
  });
  it("knows the portal of a page and never leaves it after login", () => {
    expect(["/admin/orders", "/vendor", "/delivery-partner/earnings", "/doctor", "/doctor/dr-rao", "/vendors", "/"].map(portalOfPath)).toEqual(["admin", "vendor", "delivery", "doctor", "shop", "shop", "shop"]);
    expect(safeNext("admin", "/admin/orders?code=X")).toBe("/admin/orders?code=X");
    for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "/vendor", "/admin/login", undefined]) expect(safeNext("admin", bad)).toBeUndefined();
  });
});
