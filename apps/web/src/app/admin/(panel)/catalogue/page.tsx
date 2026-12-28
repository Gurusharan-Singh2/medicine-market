import { ActionButton } from "@/components/portal/action-button";
import { SectionTabs } from "@/components/portal/sections";
import { Badge, Card, Table, Td } from "@/components/ui";
import { adminSections } from "@/lib/sections";
import { requireUser } from "@/lib/session";
import { inr } from "@/lib/utils";
import { getSetting, imageFor } from "@medical/core";
import { categories, compositions, db, products, SECTION, vendors } from "@medical/database";
import { and, asc, eq, like, or, sql } from "drizzle-orm";
import { CategoryManager } from "./category-manager";
import { DetailsCard } from "./details-form";
import { EditProduct } from "./edit-product";
import { ImportCsvCard } from "./import-form";

const A = "/api/v1/admin/actions";

export default async function Catalogue({ searchParams }: { searchParams: Promise<{ q?: string; section?: string }> }) {
  await requireUser({ roles: ["admin"], permission: "catalog.manage" });
  const { q = "", section } = await searchParams;
  const { all, current } = await adminSections(section);
  const counts = await db.select({ id: products.sectionId, n: sql<number>`COUNT(*)` }).from(products).groupBy(products.sectionId);
  const tabs = all.map((s) => ({ ...s, count: Number(counts.find((c) => c.id === s.id)?.n ?? 0) }));
  const [rows, cats, approvedVendors, images] = await Promise.all([
    db.select({ p: products, cat: categories.name, comp: compositions.name }).from(products).innerJoin(categories, eq(categories.id, products.categoryId)).leftJoin(compositions, eq(compositions.id, products.compositionId)).where(and(eq(products.sectionId, current.id), q ? or(like(products.name, `%${q}%`), like(compositions.name, `%${q}%`)) : undefined)).orderBy(asc(products.name)).limit(60),
    db.select().from(categories).where(eq(categories.sectionId, current.id)).orderBy(asc(categories.sortOrder)),
    db.select({ id: vendors.id, name: vendors.businessName }).from(vendors).where(and(eq(vendors.kycStatus, "approved"), eq(vendors.sectionId, current.id))).orderBy(asc(vendors.id)),
    getSetting("images"),
  ]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Catalogue</h1>
        <ActionButton url="/api/v1/admin/sync-mongo" variant="outline" done="Synced to MongoDB">Sync MongoDB</ActionButton>
      </div>
      <SectionTabs sections={tabs} current={current.id} />
      {current.id === SECTION.medicine && <p className="text-sm text-ink-3">Product information must come from verified sources and be reviewed by a qualified pharmacist before it is marked “reviewed”. Restricted items can never be ordered online.</p>}
      <ImportCsvCard key={current.id} sections={all} current={current} categories={cats.map((c) => ({ id: c.id, name: c.name }))} vendors={approvedVendors} />
      {tabs.find((t) => t.id === current.id)?.count ? <DetailsCard key={`d${current.id}`} section={current} /> : null}
      <form><input type="hidden" name="section" value={current.id} /><input name="q" defaultValue={q} placeholder="Search name or composition" className="h-10 w-full max-w-md rounded-xl border border-line px-3 text-sm" /></form>
      <Table head={["Product", "Category", "MRP", "Flags", ""]}>
        {rows.map(({ p, cat, comp }) => (
          <tr key={p.id}>
            <Td><b>{p.name}</b><div className="text-xs text-ink-3">{[comp, p.packSize].filter(Boolean).join(" · ")}</div></Td>
            <Td>{cat}</Td>
            <Td>{inr(p.mrp)}</Td>
            <Td><div className="flex flex-wrap gap-1">{p.rxRequired && <Badge tone="amber">Rx</Badge>}{p.restricted && <Badge tone="red">Restricted</Badge>}{p.verified ? <Badge tone="blue">Reviewed</Badge> : <Badge>Unreviewed</Badge>}{!p.active && <Badge tone="red">Inactive</Badge>}{p.isDemo && <Badge>Demo</Badge>}</div></Td>
            <Td><div className="flex flex-wrap gap-1">
              <EditProduct id={p.id} name={p.name} />
              <ActionButton url={A} body={{ action: "product.update", productId: p.id, verified: !p.verified }} variant="outline" done="Updated">{p.verified ? "Unmark reviewed" : "Mark reviewed"}</ActionButton>
              <ActionButton url={A} body={{ action: "product.update", productId: p.id, restricted: !p.restricted }} variant="outline" done="Updated">{p.restricted ? "Lift restriction" : "Restrict"}</ActionButton>
              <ActionButton url={A} body={{ action: "product.update", productId: p.id, active: !p.active }} variant="ghost" done="Updated">{p.active ? "Deactivate" : "Activate"}</ActionButton>
            </div></Td>
          </tr>
        ))}
      </Table>
      {!rows.length && <p className="text-sm text-ink-3">{q ? "Nothing found." : `No ${current.name.toLowerCase()} items yet. Upload the first ones above.`}</p>}
      <Card className="p-4">
        <CategoryManager key={current.id} sectionId={current.id} rows={cats.map((c) => ({ id: c.id, name: c.name, slug: c.slug, color: c.color, sortOrder: c.sortOrder, parentId: c.parentId, image: images[`category:${c.slug}`] ?? "", fallback: imageFor({}, `category:${c.slug}`), commission: c.commissionPct }))} />
      </Card>
    </div>
  );
}
