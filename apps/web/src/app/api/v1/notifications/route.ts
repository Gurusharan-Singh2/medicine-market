import { route } from "@/lib/api";
import { db, notifications } from "@medical/database";
import { and, desc, eq, isNull } from "drizzle-orm";

export const GET = route({ auth: true }, async ({ user }) => ({
  items: await db.select().from(notifications).where(and(eq(notifications.userId, user!.id), eq(notifications.channel, "in_app"))).orderBy(desc(notifications.id)).limit(30),
}));
export const POST = route({ auth: true }, async ({ user }) => {
  await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, user!.id), isNull(notifications.readAt)));
  return { ok: true };
});
