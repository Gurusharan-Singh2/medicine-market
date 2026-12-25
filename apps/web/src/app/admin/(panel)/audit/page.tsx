import { Table, Td } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate } from "@/lib/utils";
import { auditLogs, db } from "@medical/database";
import { desc } from "drizzle-orm";

export default async function Audit() {
  await requireUser({ roles: ["admin"], permission: "audit.view" });
  const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(200);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Audit log</h1>
      <Table head={["Time", "Actor", "Action", "Entity", "Details", "IP"]}>
        {rows.map((r) => <tr key={r.id} className="text-xs"><Td>{fmtDate(r.createdAt)}</Td><Td>{r.actorRole ?? "system"} #{r.actorId ?? "—"}</Td><Td>{r.action}</Td><Td>{r.entity} {r.entityId}</Td><Td className="max-w-xs truncate">{r.meta ? JSON.stringify(r.meta).slice(0, 120) : ""}</Td><Td>{r.ip}</Td></tr>)}
      </Table>
    </div>
  );
}
