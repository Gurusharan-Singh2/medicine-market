import { requireUser } from "@/lib/session";
import { db, laboratories, labTestPrices, labTests } from "@medical/database";
import { and, asc, eq } from "drizzle-orm";
import { PriceRow } from "./price-row";

export default async function Catalogue() {
  const u = await requireUser({ roles: ["lab"] });
  const [lab] = await db.select().from(laboratories).where(eq(laboratories.userId, u.id)).limit(1);
  if (!lab) return null;
  const rows = await db.select({ t: labTests, price: labTestPrices.price, active: labTestPrices.active }).from(labTests).leftJoin(labTestPrices, and(eq(labTestPrices.testId, labTests.id), eq(labTestPrices.labId, lab.id))).orderBy(asc(labTests.isPackage), asc(labTests.name));
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold">Tests & prices</h1>
      <p className="text-sm text-ink-3">Preparation instructions and parameters come from the central catalogue (managed by admin). Set your price and availability.</p>
      <div className="divide-y divide-line rounded-card border border-line bg-white">
        {rows.map((r) => <PriceRow key={r.t.id} testId={r.t.id} name={r.t.name} mrp={r.t.mrp} prep={r.t.preparation} price={r.price} active={r.active ?? false} />)}
      </div>
    </div>
  );
}
