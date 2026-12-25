import { route } from "@/lib/api";
import { mockComplete, notFound } from "@medical/core";
import { db, payments } from "@medical/database";
import { eq } from "drizzle-orm";
import { z } from "zod";

/** Sandbox gateway: simulates the payment provider. Only available with the mock provider. */
export const POST = route({ auth: true, body: z.object({ providerOrderId: z.string().max(80), outcome: z.enum(["success", "failure"]) }) }, async ({ user, body }) => {
  const [p] = await db.select({ userId: payments.userId }).from(payments).where(eq(payments.providerOrderId, body.providerOrderId)).limit(1);
  if (!p || p.userId !== user!.id) throw notFound();
  return mockComplete(body.providerOrderId, body.outcome);
});
