import { Badge, Card, Table, Td } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate, inr } from "@/lib/utils";
import { cities, db, payoutRules, zones } from "@medical/database";
import { desc } from "drizzle-orm";
import { PayoutTools } from "./tools";

export default async function Payouts() {
  await requireUser({ roles: ["admin"], permission: "payouts.configure" });
  const [rules, cs, zs] = await Promise.all([db.select().from(payoutRules).orderBy(desc(payoutRules.id)), db.select().from(cities), db.select().from(zones)]);
  const scope = (r: (typeof rules)[number]) => (r.zoneId ? `Zone: ${zs.find((z) => z.id === r.zoneId)?.name}` : r.cityId ? `City: ${cs.find((c) => c.id === r.cityId)?.name}` : "Global");
  const now = new Date();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Delivery partner payout rules</h1>
      <p className="text-sm text-ink-3">Earnings = max(minimum, (base + distance + order-value incentive + waiting + bonuses) × peak multiplier), capped at maximum, plus tips. Each new rule is a new version; the rule active at assignment is snapshotted, so changes never affect assigned or completed deliveries. Customer delivery fees are configured separately in Settings. Demo values are illustrative, not market rates.</p>
      <Table head={["Rule", "Scope", "Base / incl. km / per km", "Order value", "Min / max", "Peak", "Effective", ""]}>
        {rules.map((r) => {
          const live = r.active && r.effectiveFrom <= now && (!r.effectiveTo || r.effectiveTo > now);
          return (
            <tr key={r.id}>
              <Td><b>{r.name}</b><div className="text-xs text-ink-3">v{r.version}</div></Td>
              <Td>{scope(r)}</Td>
              <Td>{inr(r.basePay)} / {Number(r.includedKm)} km / {inr(r.perKm)}</Td>
              <Td>{Number(r.orderValuePct)}%{r.orderValueCap ? ` (cap ${inr(r.orderValueCap)})` : ""}</Td>
              <Td>{inr(r.minPayout)} / {r.maxPayout ? inr(r.maxPayout) : "—"}</Td>
              <Td>×{Number(r.peakMultiplier)} {(r.peakHours ?? []).map((p) => `${p.from}–${p.to}`).join(", ")}</Td>
              <Td className="text-xs">{fmtDate(r.effectiveFrom)} → {r.effectiveTo ? fmtDate(r.effectiveTo) : "open"}</Td>
              <Td>{live ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}</Td>
            </tr>
          );
        })}
      </Table>
      <Card className="p-4"><PayoutTools rules={rules.map((r) => ({ id: r.id, name: `${r.name} v${r.version}` }))} cities={cs.filter((c) => c.active).map((c) => ({ id: c.id, name: c.name }))} zones={zs.filter((z) => z.active).map((z) => ({ id: z.id, name: z.name }))} /></Card>
    </div>
  );
}
