import { ActionButton } from "@/components/portal/action-button";
import { Badge, Card, Table, Td } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { inr } from "@/lib/utils";
import { banners, coupons, db } from "@medical/database";
import { CouponForm } from "./coupon-form";

const A = "/api/v1/admin/actions";

export default async function Marketing() {
  await requireUser({ roles: ["admin"], permission: "coupons.manage" });
  const [cs, bs] = await Promise.all([db.select().from(coupons), db.select().from(banners).orderBy(banners.sortOrder)]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Coupons & homepage banners</h1>
      <Card className="p-4">
        <Table head={["Code", "Offer", "Min order", "Used", "Status", ""]}>
          {cs.map((c) => <tr key={c.id}><Td><b>{c.code}</b></Td><Td>{c.description}</Td><Td>{inr(c.minOrder)}</Td><Td>{c.used}{c.usageLimit ? ` / ${c.usageLimit}` : ""}</Td><Td>{c.active ? <Badge tone="green">Active</Badge> : <Badge>Off</Badge>}</Td><Td><ActionButton url={A} body={{ action: "coupon.upsert", code: c.code, description: c.description, type: c.type, value: Number(c.value), maxDiscount: c.maxDiscount ? Number(c.maxDiscount) : null, minOrder: Number(c.minOrder), usageLimit: c.usageLimit, active: !c.active }} variant="outline" done="Updated">{c.active ? "Disable" : "Enable"}</ActionButton></Td></tr>)}
        </Table>
        <div className="mt-4"><CouponForm /></div>
      </Card>
      <Card className="p-4">
        <h2 className="mb-2 text-sm font-bold">Banners</h2>
        <Table head={["Title", "Link", "Order", "Status", ""]}>
          {bs.map((b) => <tr key={b.id}><Td><b>{b.title}</b><div className="text-xs text-ink-3">{b.subtitle}</div></Td><Td>{b.href}</Td><Td>{b.sortOrder}</Td><Td>{b.active ? <Badge tone="green">Live</Badge> : <Badge>Hidden</Badge>}</Td><Td><ActionButton url={A} body={{ action: "banner.upsert", id: b.id, title: b.title, subtitle: b.subtitle ?? undefined, cta: b.cta ?? undefined, href: b.href, tone: b.tone, sortOrder: b.sortOrder, active: !b.active }} variant="outline" done="Updated">{b.active ? "Hide" : "Show"}</ActionButton></Td></tr>)}
        </Table>
      </Card>
    </div>
  );
}
