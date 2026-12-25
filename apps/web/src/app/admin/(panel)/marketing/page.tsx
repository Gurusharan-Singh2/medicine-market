import { ActionButton } from "@/components/portal/action-button";
import { Badge, Card, Table, Td } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { inr } from "@/lib/utils";
import { coupons, db } from "@medical/database";
import Link from "next/link";
import { CouponForm } from "./coupon-form";

const A = "/api/v1/admin/actions";

export default async function Marketing() {
  await requireUser({ roles: ["admin"], permission: "coupons.manage" });
  const cs = await db.select().from(coupons);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Coupons</h1>
      <Card className="p-4">
        <Table head={["Code", "Offer", "Min order", "Used", "Status", ""]}>
          {cs.map((c) => <tr key={c.id}><Td><b>{c.code}</b></Td><Td>{c.description}</Td><Td>{inr(c.minOrder)}</Td><Td>{c.used}{c.usageLimit ? ` / ${c.usageLimit}` : ""}</Td><Td>{c.active ? <Badge tone="green">Active</Badge> : <Badge>Off</Badge>}</Td><Td><ActionButton url={A} body={{ action: "coupon.upsert", code: c.code, description: c.description, type: c.type, value: Number(c.value), maxDiscount: c.maxDiscount ? Number(c.maxDiscount) : null, minOrder: Number(c.minOrder), usageLimit: c.usageLimit, active: !c.active }} variant="outline" done="Updated">{c.active ? "Disable" : "Enable"}</ActionButton></Td></tr>)}
        </Table>
        <div className="mt-4"><CouponForm /></div>
      </Card>
      <p className="text-sm text-ink-3">Banners, themes and pictures are now in <Link href="/admin/storefront" className="font-semibold text-brand-600 hover:underline">Home page & themes</Link>.</p>
    </div>
  );
}
