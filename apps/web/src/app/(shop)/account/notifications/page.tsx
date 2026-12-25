import { Card, EmptyState } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate } from "@/lib/utils";
import { db, notifications } from "@medical/database";
import { and, desc, eq } from "drizzle-orm";
import { Bell } from "lucide-react";
import Link from "next/link";

export default async function Notifications() {
  const u = await requireUser({ next: "/account/notifications" });
  const rows = await db.select().from(notifications).where(and(eq(notifications.userId, u.id), eq(notifications.channel, "in_app"))).orderBy(desc(notifications.id)).limit(50);
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold md:text-2xl">Notifications</h1>
      {!rows.length && <EmptyState icon={<Bell className="size-6" />} title="No notifications" />}
      {rows.map((n) => (
        <Card key={n.id} className="p-3 text-sm">
          {n.link ? <Link href={n.link} className="font-semibold">{n.title}</Link> : <b>{n.title}</b>}
          <div className="text-ink-2">{n.body}</div>
          <div className="text-xs text-ink-3">{fmtDate(n.createdAt)}</div>
        </Card>
      ))}
    </div>
  );
}
