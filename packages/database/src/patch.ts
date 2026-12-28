/**
 * Idempotent data patches applied after migrate + seed (safe to re-run; works on existing and fresh databases).
 * 2026-12: Sexual Wellness category with sub-categories and demo products, stocked at approved retail pharmacies.
 * 2026-12: Serviceable PIN codes (delivery is allowed only to active PIN codes; manage them in Admin → PIN codes).
 */
import { and, eq, sql } from "drizzle-orm";
import { banners, brands, categories, cities, closeDb, compositions, db, inventoryBatches, products, servicePincodes, vendorInventory, vendorLicences, vendors, zones } from "./index";

const PARENT = { name: "Sexual Wellness", slug: "sexual-wellness", icon: "heart-handshake", color: "#fdeef6", sortOrder: 9 };
const SUBS = [
  { name: "Condoms", slug: "condoms", icon: "shield-check" },
  { name: "Lubricants & Gels", slug: "lubricants-gels", icon: "droplets" },
  { name: "Pregnancy & Ovulation Tests", slug: "pregnancy-ovulation-tests", icon: "test-tube" },
  { name: "Intimate Hygiene", slug: "intimate-hygiene", icon: "sparkle" },
];
/** [sub slug, brand, name, form, pack, mrp, composition] — fictional demo brands */
const ITEMS: [string, string, string, string, string, number, string | null][] = [
  ["condoms", "Velmora", "Ultra Thin Condoms", "Condom", "Pack of 10", 180, null],
  ["condoms", "Velmora", "Dotted Condoms", "Condom", "Pack of 10", 170, null],
  ["condoms", "Wellora", "Extra Lubricated Condoms", "Condom", "Pack of 3", 60, null],
  ["condoms", "Wellora", "Long Lasting Condoms", "Condom", "Pack of 10", 220, null],
  ["lubricants-gels", "Lumora", "Water-Based Personal Lubricant Gel", "Gel", "Tube of 50 ml", 299, null],
  ["lubricants-gels", "Lumora", "Aloe Vera Personal Lubricant", "Gel", "Tube of 100 ml", 399, null],
  ["pregnancy-ovulation-tests", "Medvia", "Pregnancy Test Kit", "Test Kit", "1 card", 60, null],
  ["pregnancy-ovulation-tests", "Medvia", "Digital Pregnancy Test", "Test Kit", "1 device", 499, null],
  ["pregnancy-ovulation-tests", "Nuvaro", "Ovulation Test Strips", "Test Kit", "Pack of 5", 349, null],
  ["intimate-hygiene", "Orvella", "Intimate Hygiene Wipes", "Wipes", "Pack of 10", 149, null],
  ["intimate-hygiene", "Orvella", "pH-Balanced Intimate Wash", "Liquid", "Bottle of 100 ml", 225, null],
];

/** Lucknow demo PIN codes mapped to the seeded zones. Chowk is inactive to demo an unserviceable PIN code. */
const PINCODES: { pincode: string; area: string; zone: string | null; lat: number; lng: number; active: boolean }[] = [
  { pincode: "226001", area: "Hazratganj", zone: "hazratganj", lat: 26.8505, lng: 80.9466, active: true },
  { pincode: "226010", area: "Gomti Nagar", zone: "gomti-nagar", lat: 26.8559, lng: 81.0076, active: true },
  { pincode: "226024", area: "Aliganj", zone: "aliganj", lat: 26.8915, lng: 80.9414, active: true },
  { pincode: "226016", area: "Indira Nagar", zone: "indira-nagar", lat: 26.879, lng: 80.999, active: true },
  { pincode: "226005", area: "Alambagh", zone: "alambagh", lat: 26.8137, lng: 80.905, active: true },
  { pincode: "226018", area: "Aminabad", zone: "aminabad", lat: 26.8435, lng: 80.9247, active: true },
  { pincode: "226003", area: "Chowk", zone: null, lat: 26.8686, lng: 80.9107, active: false },
];

async function patchPincodes() {
  const [city] = await db.select({ id: cities.id }).from(cities).where(and(eq(cities.slug, "lucknow"), eq(cities.active, true))).limit(1);
  if (!city) return console.log("patch: demo pincodes skipped (Lucknow is not an active city)");
  const zrows = await db.select({ id: zones.id, slug: zones.slug }).from(zones).where(eq(zones.cityId, city.id));
  let added = 0;
  for (const p of PINCODES) {
    const [ex] = await db.select({ id: servicePincodes.id }).from(servicePincodes).where(eq(servicePincodes.pincode, p.pincode)).limit(1);
    if (ex) continue; // never override an admin's active/inactive choice
    await db.insert(servicePincodes).values({ pincode: p.pincode, cityId: city.id, zoneId: zrows.find((z) => z.slug === p.zone)?.id ?? null, areaName: p.area, lat: String(p.lat), lng: String(p.lng), active: p.active });
    added++;
  }
  console.log(`patch: service pincodes ready (${added} new)`);
}

const slugify = (x: string) => x.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

async function upsertCategory(c: { name: string; slug: string; icon: string; color?: string; sortOrder?: number; parentId?: number | null }) {
  const [ex] = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, c.slug)).limit(1);
  if (ex) return ex.id;
  const [r] = await db.insert(categories).values({ name: c.name, slug: c.slug, icon: c.icon, color: c.color ?? "#fdeef6", sortOrder: c.sortOrder ?? 50, parentId: c.parentId ?? null });
  return r.insertId;
}

async function main() {
  const [{ n }] = (await db.select({ n: sql<number>`COUNT(*)` }).from(vendors)) as [{ n: number }];
  if (!Number(n)) return console.log("patch: no vendors yet (seed first) — skipped");

  const parentId = await upsertCategory(PARENT);
  const subIds: Record<string, number> = {};
  for (const [i, s] of SUBS.entries()) subIds[s.slug] = await upsertCategory({ ...s, parentId, sortOrder: 100 + i });

  const retail = await db
    .select({ id: vendors.id })
    .from(vendors)
    .innerJoin(vendorLicences, eq(vendorLicences.vendorId, vendors.id))
    .where(and(eq(vendors.kycStatus, "approved"), eq(vendorLicences.type, "retail"), eq(vendorLicences.verified, true)));

  let added = 0;
  for (const [sub, brandName, name, form, pack, mrp, comp] of ITEMS) {
    const slug = `${slugify(`${brandName} ${name}`)}-sw`;
    let [p] = await db.select({ id: products.id }).from(products).where(eq(products.slug, slug)).limit(1);
    if (!p) {
      let [b] = await db.select({ id: brands.id }).from(brands).where(eq(brands.name, brandName)).limit(1);
      if (!b) b = { id: (await db.insert(brands).values({ name: brandName, slug: slugify(brandName) }))[0].insertId };
      let compositionId: number | null = null;
      if (comp) {
        const [c] = await db.select({ id: compositions.id }).from(compositions).where(eq(compositions.name, comp)).limit(1);
        compositionId = c?.id ?? (await db.insert(compositions).values({ name: comp }))[0].insertId;
      }
      const [r] = await db.insert(products).values({
        slug, name: `${brandName} ${name}`, categoryId: subIds[sub]!, brandId: b.id, compositionId, form, packSize: pack, mrp: mrp.toFixed(2), gstPct: "12.00",
        description: `Demo listing for ${name.toLowerCase()}. Delivered in discreet packaging. Read the instructions on the pack before use.`,
        storage: "Store in a cool, dry place away from direct sunlight.", popularity: 400 + added * 10,
      });
      p = { id: r.insertId };
      added++;
    }
    for (const v of retail) {
      const [inv] = await db.select({ id: vendorInventory.id }).from(vendorInventory).where(and(eq(vendorInventory.vendorId, v.id), eq(vendorInventory.productId, p.id))).limit(1);
      if (inv) continue;
      const stock = 25 + ((p.id * 7 + v.id * 3) % 60);
      const [ir] = await db.insert(vendorInventory).values({ vendorId: v.id, productId: p.id, price: (Math.round(mrp * (0.8 + ((p.id + v.id) % 15) / 100)) || 1).toFixed(2), stock });
      await db.insert(inventoryBatches).values({ inventoryId: ir.insertId, batchNo: `SW${p.id}${v.id}`, expiry: new Date(Date.now() + 400 * 86400000).toISOString().slice(0, 10), qty: stock });
    }
  }
  console.log(`patch: sexual wellness ready (${added} new products, ${retail.length} pharmacies stocked)`);
}

/** The "Sexual wellness" slide used to be written into the home page; it is now an ordinary banner, editable in Admin. */
async function patchBanners() {
  const href = "/medicines/category/sexual-wellness";
  const [ex] = await db.select({ id: banners.id }).from(banners).where(eq(banners.href, href)).limit(1);
  if (ex) return;
  await db.insert(banners).values({ title: "Sexual wellness", subtitle: "Condoms, lubricants, pregnancy tests & intimate care", cta: "Explore", href, tone: "pink", sortOrder: 4 });
  console.log("patch: sexual wellness banner added");
}

patchPincodes()
  .then(patchBanners)
  .then(main)
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
    process.exit(process.exitCode ?? 0);
  });
