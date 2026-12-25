import { ActionButton } from "@/components/portal/action-button";
import { Badge, Card, statusTone } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate, statusLabel } from "@/lib/utils";
import { db, notifications, supportTickets, users } from "@medical/database";
import { desc, eq, ne } from "drizzle-orm";

const A = "/api/v1/admin/actions";

export default async function Support() {
  await requireUser({ roles: ["admin", "support"], permission: "support.handle" });
  const [tickets, notes] = await Promise.all([
    db.select({ t: supportTickets, name: users.name, phone: users.phone }).from(supportTickets).innerJoin(users, eq(users.id, supportTickets.userId)).orderBy(desc(supportTickets.id)).limit(50),
    db.select().from(notifications).where(ne(notifications.channel, "in_app")).orderBy(desc(notifications.id)).limit(20),
  ]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Customer support</h1>
      {!tickets.length && <Card className="p-4 text-sm text-ink-3">No tickets.</Card>}
      {tickets.map(({ t, name, phone }) => (
        <Card key={t.id} className="space-y-1 p-4 text-sm">
          <div className="flex justify-between"><b>#{t.id} {t.subject}</b><Badge tone={statusTone(t.status)}>{statusLabel(t.status)}</Badge></div>
          <div className="text-xs text-ink-3">{name} · {phone} · {t.category}{t.orderId ? ` · order ${t.orderId}` : ""} · {fmtDate(t.createdAt)}</div>
          <p className="text-ink-2">{t.message}</p>
          <div className="flex gap-2">
            {t.status === "open" && <ActionButton url={A} body={{ action: "ticket.update", ticketId: t.id, status: "in_progress" }} done="Picked up">Pick up</ActionButton>}
            {t.status !== "resolved" && t.status !== "closed" && <ActionButton url={A} body={{ action: "ticket.update", ticketId: t.id, status: "resolved" }} askReason reasonLabel="Resolution" done="Resolved">Resolve</ActionButton>}
          </div>
        </Card>
      ))}
      <Card className="p-4">
        <h2 className="mb-2 text-sm font-bold">Outgoing notifications (mock SMS / email / push log)</h2>
        <ul className="divide-y divide-line text-xs">{notes.map((n) => <li key={n.id} className="py-1.5">{n.channel.toUpperCase()} · {n.status} · {n.title}: {n.body}</li>)}</ul>
      </Card>
    </div>
  );
}
