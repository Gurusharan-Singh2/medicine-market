import { route } from "@/lib/api";
import { audit, forbidden } from "@medical/core";
import { db, laboratories, labTestPrices } from "@medical/database";
import { eq } from "drizzle-orm";
import { z } from "zod";
export const PUT = route({ roles: ["lab"], body: z.object({ testId: z.number().int().positive(), price: z.number().min(0).max(100000), active: z.boolean() }) }, async ({ user, body }) => {
  const [l] = await db.select({ id: laboratories.id }).from(laboratories).where(eq(laboratories.userId, user!.id)).limit(1);
  if (!l) throw forbidden();
  await db.insert(labTestPrices).values({ labId: l.id, testId: body.testId, price: body.price.toFixed(2), active: body.active }).onDuplicateKeyUpdate({ set: { price: body.price.toFixed(2), active: body.active } });
  await audit({ id: user!.id, role: "lab" }, "lab.price_update", "lab_test", body.testId, body);
  return { ok: true };
});
