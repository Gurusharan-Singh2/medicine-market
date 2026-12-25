import { route } from "@/lib/api";
import { audit } from "@medical/core";
import { db, users } from "@medical/database";
import { eq } from "drizzle-orm";

/** DPDP-style deletion request: account is locked now and personal data is purged by an operator workflow after legal retention checks. */
export const POST = route({ auth: true }, async ({ user, ip }) => {
  await db.update(users).set({ status: "deletion_requested", deletionRequestedAt: new Date() }).where(eq(users.id, user!.id));
  await audit({ id: user!.id, role: user!.role }, "account.deletion_requested", "user", user!.id, undefined, ip);
  return { ok: true };
});
