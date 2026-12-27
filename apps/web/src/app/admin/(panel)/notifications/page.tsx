import { requireUser } from "@/lib/session";
import { fcmReady, pushReady } from "@medical/core";
import { db, devicePushTokens, notifications, pushSubscriptions } from "@medical/database";
import { desc, eq } from "drizzle-orm";
import { NotificationComposer } from "./composer";

export const dynamic = "force-dynamic";

export default async function AdminNotificationsPage() {
  await requireUser({ roles: ["admin"], permission: "settings.manage" });

  const [appRows, webRows, logs] = await Promise.all([
    db.select({ userId: devicePushTokens.userId }).from(devicePushTokens).catch(() => []),
    db.select({ userId: pushSubscriptions.userId }).from(pushSubscriptions).catch(() => []),
    db
      .select({
        id: notifications.id,
        title: notifications.title,
        body: notifications.body,
        link: notifications.link,
        status: notifications.status,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(eq(notifications.template, "admin_broadcast"))
      .orderBy(desc(notifications.id))
      .limit(20)
      .catch(() => []),
  ]);

  const reachableUsers = Math.max(
    new Set([
      ...appRows.map((r) => r.userId).filter((v): v is number => v !== null),
      ...webRows.map((r) => r.userId),
    ]).size,
    appRows.length > 0 ? 1 : 0,
  );

  return (
    <div className="max-w-5xl space-y-4">
      <div>
        <h1 className="text-xl font-bold">Push notifications</h1>
        <p className="mt-1 text-sm text-ink-3">Send instant alerts to the Android upper notification bar, lock screen, and web browsers.</p>
      </div>
      <NotificationComposer
        initial={{
          fcmReady: fcmReady(),
          webPushReady: pushReady(),
          appDevices: appRows.length,
          webSubscriptions: webRows.length,
          reachableUsers,
          recent: logs,
        }}
      />
    </div>
  );
}
