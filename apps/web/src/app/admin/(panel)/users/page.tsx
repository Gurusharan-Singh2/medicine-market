import { ActionButton } from "@/components/portal/action-button";
import { Badge, Card, statusTone, Table, Td } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate, statusLabel } from "@/lib/utils";
import { PERMISSIONS, ROLE_PERMISSIONS } from "@medical/core";
import { db, users, ROLES } from "@medical/database";
import { desc, eq } from "drizzle-orm";
import Link from "next/link";

const A = "/api/v1/admin/actions";

export default async function Users({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const me = await requireUser({ roles: ["admin"], permission: "users.manage" });
  const role = (await searchParams).role;
  const rows = await db.select().from(users).where(role && (ROLES as readonly string[]).includes(role) ? eq(users.role, role as (typeof ROLES)[number]) : undefined).orderBy(desc(users.id)).limit(100);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Users & roles</h1>
      <div className="flex flex-wrap gap-2 text-xs">{["", ...ROLES].map((r) => <Link key={r} href={r ? `/admin/users?role=${r}` : "/admin/users"} className={`rounded-full border px-3 py-1 ${role === r || (!role && !r) ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>{r || "All"}</Link>)}</div>
      <Table head={["User", "Role", "Status", "Last login", ""]}>
        {rows.map((u) => (
          <tr key={u.id}>
            <Td><b>{u.name ?? "—"}</b><div className="text-xs text-ink-3">{u.email ?? u.phone}{u.totpSecret ? " · 2FA on" : ""}</div></Td>
            <Td>{u.role}</Td>
            <Td><Badge tone={statusTone(u.status === "active" ? "approved" : u.status)}>{statusLabel(u.status)}</Badge></Td>
            <Td className="text-xs">{fmtDate(u.lastLoginAt)}</Td>
            <Td>{u.id !== me.id && (u.status === "active" ? <ActionButton url={A} body={{ action: "user.status", userId: u.id, status: "suspended" }} variant="outline" done="Suspended">Suspend</ActionButton> : <ActionButton url={A} body={{ action: "user.status", userId: u.id, status: "active" }} done="Reactivated">Reactivate</ActionButton>)}</Td>
          </tr>
        ))}
      </Table>
      <Card className="p-4">
        <h2 className="mb-2 text-sm font-bold">Role permissions (enforced server-side)</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {ROLES.map((r) => <div key={r} className="text-xs"><b className="text-sm">{r}</b><div className="text-ink-3">{ROLE_PERMISSIONS[r].map((p) => PERMISSIONS[p]).join(" · ") || "Own account only"}</div></div>)}
        </div>
      </Card>
    </div>
  );
}
