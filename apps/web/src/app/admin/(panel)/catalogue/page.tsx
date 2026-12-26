import { ActionButton } from "@/components/portal/action-button";
import { Badge, Card, Table, Td } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { inr } from "@/lib/utils";
import { getSetting, imageFor } from "@medical/core";
import { categories, compositions, db, products, vendors } from "@medical/database";
import { asc, eq, like, or } from "drizzle-orm";
import { CategoryManager } from "./category-manager";
import { ImportCsvCard } from "./import-form";

const A = "/api/v1/admin/actions";

export default async function Catalogue({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser({ roles: ["admin"], permission: "catalog.manage" });
  const q = (await searchParams).q ?? "";
  const [rows, cats, approvedVendors, images] = await Promise.all([
    db.select({ p: products, cat: categories.name, comp: compositions.name }).from(products).innerJoin(categories, eq(categories.id, products.categoryId)).leftJoin(compositions, eq(compositions.id, products.compositionId)).where(q ? or(like(products.name, `%${q}%`), like(compositions.name, `%${q}%`)) : undefined).orderBy(asc(products.name)).limit(60),
    db.select().from(categories).orderBy(asc(categories.sortOrder)),
    db.select({ id: vendors.id, name: vendors.businessName }).from(vendors).where(eq(vendors.kycStatus, "approved")).orderBy(asc(vendors.id)),
    getSetting("images"),
  ]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Medicine catalogue</h1>
        <ActionButton url="/api/v1/admin/sync-mongo" variant="outline" done="Synced to MongoDB">Sync MongoDB</ActionButton>
      </div>
      <p className="text-sm text-ink-3">Product information must come from verified sources and be reviewed by a qualified pharmacist before it is marked “reviewed”. Restricted items can never be ordered online.</p>
      <ImportCsvCard categories={cats.map((c) => ({ id: c.id, name: c.name }))} vendors={approvedVendors} />
      <form><input name="q" defaultValue={q} placeholder="Search name or composition" className="h-10 w-full max-w-md rounded-xl border border-line px-3 text-sm" /></form>
      <Table head={["Product", "Category", "MRP", "Flags", ""]}>
        {rows.map(({ p, cat, comp }) => (
          <tr key={p.id}>
            <Td><b>{p.name}</b><div className="text-xs text-ink-3">{comp} · {p.packSize}</div></Td>
            <Td>{cat}</Td>
            <Td>{inr(p.mrp)}</Td>
            <Td><div className="flex flex-wrap gap-1">{p.rxRequired && <Badge tone="amber">Rx</Badge>}{p.restricted && <Badge tone="red">Restricted</Badge>}{p.verified ? <Badge tone="blue">Reviewed</Badge> : <Badge>Unreviewed</Badge>}{!p.active && <Badge tone="red">Inactive</Badge>}{p.isDemo && <Badge>Demo</Badge>}</div></Td>
            <Td><div className="flex flex-wrap gap-1">
              <ActionButton url={A} body={{ action: "product.update", productId: p.id, verified: !p.verified }} variant="outline" done="Updated">{p.verified ? "Unmark reviewed" : "Mark reviewed"}</ActionButton>
              <ActionButton url={A} body={{ action: "product.update", productId: p.id, restricted: !p.restricted }} variant="outline" done="Updated">{p.restricted ? "Lift restriction" : "Restrict"}</ActionButton>
              <ActionButton url={A} body={{ action: "product.update", productId: p.id, active: !p.active }} variant="ghost" done="Updated">{p.active ? "Deactivate" : "Activate"}</ActionButton>
            </div></Td>
          </tr>
        ))}
      </Table>
      <Card className="p-4">
        <CategoryManager rows={cats.map((c) => ({ id: c.id, name: c.name, slug: c.slug, color: c.color, sortOrder: c.sortOrder, parentId: c.parentId, image: images[`category:${c.slug}`] ?? "", fallback: imageFor({}, `category:${c.slug}`), commission: c.commissionPct }))} />
      </Card>
    </div>
  );
}
