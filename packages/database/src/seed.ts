/**
 * Seeds the medical database with fictional Lucknow demo data and runs a handful of orders through the
 * real order engine so dashboards, earnings and the ledger have consistent sample data.
 * Safe to re-run: it refuses to seed twice unless SEED_FORCE=1 (then use `npm run db:reset`).
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  addresses, banners, blogCategories, blogPosts, brands, categories, cities, closeDb, commissionRules, compositions, coupons, customerProfiles, db,
  deliveryPartners, doctors, inventoryBatches, laboratories, labTestPrices, labTests, legalDocuments, manufacturers, payoutRules, permissions,
  prescriptions, products, rolePermissions, settings, specializations, users, vendorInventory, vendorLicences, vendors, zones, ROLES,
} from "./index";
import * as D from "./seed-data";

let s = 20260101;
const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]!;
const slugify = (x: string) => x.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const money = (n: number) => n.toFixed(2);
const days = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

async function main() {
  const core = await import("@medical/core");
  const [existing] = await db.select({ n: sql<number>`COUNT(*)` }).from(users);
  if (Number(existing?.n) > 0 && process.env.SEED_FORCE !== "1") {
    console.log("Database already has data — skipping seed. Run `npm run db:reset` for a fresh demo database.");
    return;
  }

  /* settings & permissions */
  for (const [key, value] of Object.entries(core.DEFAULT_SETTINGS)) await db.insert(settings).values({ key, value }).onDuplicateKeyUpdate({ set: { value } });
  for (const [key, description] of Object.entries(core.PERMISSIONS)) await db.insert(permissions).values({ key, description }).onDuplicateKeyUpdate({ set: { description } });
  for (const role of ROLES) for (const p of core.ROLE_PERMISSIONS[role]) await db.insert(rolePermissions).values({ role, permission: p }).onDuplicateKeyUpdate({ set: { permission: p } });

  /* geography */
  const [cityRes] = await db.insert(cities).values({ name: D.CITY.name, slug: D.CITY.slug, state: D.CITY.state, lat: String(D.CITY.lat), lng: String(D.CITY.lng), maxRadiusKm: "6.00" });
  const cityId = cityRes.insertId;
  const zoneIds: Record<string, number> = {};
  for (const z of D.ZONES) {
    const [r] = await db.insert(zones).values({ cityId, name: z.name, slug: z.slug, centerLat: String(z.lat), centerLng: String(z.lng), radiusKm: money(z.radius) });
    zoneIds[z.slug] = r.insertId;
  }

  /* staff */
  const adminTotp = process.env.ADMIN_TOTP_SECRET ?? "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
  const [adm] = await db.insert(users).values({ role: "admin", name: "Demo Super Admin", email: "admin@medical.local", passwordHash: core.hashPassword("Admin@123"), totpSecret: adminTotp });
  await db.insert(users).values({ role: "support", name: "Demo Support Agent", email: "support@medical.local", passwordHash: core.hashPassword("Support@123") });
  const adminId = adm.insertId;

  /* customers */
  const customerAddrs = [
    { name: "Aditi Sharma", phone: "9000000001", line1: "12 Ashok Marg, near Sahara Ganj", zone: "hazratganj", lat: 26.8520, lng: 80.9470, pin: "226001" },
    { name: "Rohan Kapoor", phone: "9000000002", line1: "B-45 Vibhuti Khand", zone: "gomti-nagar", lat: 26.8600, lng: 81.0040, pin: "226010" },
    { name: "Sana Ali", phone: "9000000003", line1: "22 Sector C, Aliganj", zone: "aliganj", lat: 26.8925, lng: 80.9420, pin: "226024" },
    { name: "Vikram Rao", phone: "9000000004", line1: "7/120 Indira Nagar", zone: "indira-nagar", lat: 26.8780, lng: 80.9985, pin: "226016" },
    { name: "Priya Singh", phone: "9000000005", line1: "Plot 9, Singar Nagar, Alambagh", zone: "alambagh", lat: 26.8145, lng: 80.9065, pin: "226005" },
  ];
  const customers: { userId: number; addressId: number }[] = [];
  for (const c of customerAddrs) {
    const [u] = await db.insert(users).values({ role: "customer", name: c.name, phone: c.phone, email: `${c.phone}@customer.local`, dataConsentAt: new Date() });
    await db.insert(customerProfiles).values({ userId: u.insertId });
    const [a] = await db.insert(addresses).values({ userId: u.insertId, label: "Home", recipientName: c.name, phone: c.phone, line1: c.line1, city: "Lucknow", pincode: c.pin, lat: String(c.lat), lng: String(c.lng), isDefault: true });
    customers.push({ userId: u.insertId, addressId: a.insertId });
  }

  /* catalogue */
  const catIds: Record<string, number> = {};
  for (const [i, c] of D.CATEGORIES.entries()) {
    const [r] = await db.insert(categories).values({ name: c.name, slug: c.slug, icon: c.icon, color: c.color, sortOrder: i, commissionPct: c.rx ? "8.00" : null });
    catIds[c.slug] = r.insertId;
  }
  const brandIds: number[] = [];
  for (const b of D.BRAND_NAMES) brandIds.push((await db.insert(brands).values({ name: b, slug: slugify(b) }))[0].insertId);
  const mfrIds: number[] = [];
  for (const m of D.MANUFACTURERS) mfrIds.push((await db.insert(manufacturers).values({ name: m }))[0].insertId);
  const compIds = new Map<string, number>();
  const productIds: { id: number; mrp: number; rx: boolean }[] = [];
  let n = 0;
  outer: for (let round = 0; round < 4; round++) {
    for (const t of D.PRODUCT_TEMPLATES) {
      if (n >= 200) break outer;
      const [cat, comp, strength, form, pack, mrp0, rx] = t;
      const compName = strength ? `${comp} ${strength}` : comp;
      if (!compIds.has(compName)) compIds.set(compName, (await db.insert(compositions).values({ name: compName }))[0].insertId);
      const brand = D.BRAND_NAMES[(n * 7 + round * 3) % D.BRAND_NAMES.length]!;
      const name = `${brand} ${comp}${strength ? ` ${strength}` : ""}${round > 0 && !strength ? ` ${["Plus", "Advance", "Daily"][round - 1]}` : ""}`;
      const mrp = Math.round(mrp0 * (1 + round * 0.08 + rnd() * 0.1));
      const slug = `${slugify(name)}-${n + 1}`;
      const [r] = await db.insert(products).values({
        slug, name, categoryId: catIds[cat]!, brandId: brandIds[D.BRAND_NAMES.indexOf(brand)]!, manufacturerId: pick(mfrIds), compositionId: compIds.get(compName)!,
        strength: strength || null, form, packSize: pack, mrp: money(mrp), gstPct: ["healthcare-devices", "personal-care", "fitness-nutrition"].includes(cat) ? "18.00" : "12.00",
        rxRequired: rx, schedule: rx ? "H" : null,
        description: `Demo listing for ${compName} (${form.toLowerCase()}). Product information has not been verified by a pharmacist — always read the label and follow your doctor's or pharmacist's advice.`,
        storage: "Store below 25°C in a dry place, away from direct sunlight. Keep out of reach of children.",
        verified: round === 0, reviewedBy: round === 0 ? "Demo Pharmacist (fictional)" : null, reviewedAt: round === 0 ? new Date() : null,
        popularity: Math.floor(rnd() * 1000) + (round === 0 ? 500 : 0),
      });
      productIds.push({ id: r.insertId, mrp, rx });
      n++;
    }
  }
  // A restricted demo item that must never be orderable online.
  await db.insert(products).values({ slug: "restricted-demo-item", name: "Restricted Demo Item (not for online sale)", categoryId: catIds["pain-fever"]!, form: "Tablet", packSize: "Demo", mrp: "100.00", rxRequired: true, restricted: true, schedule: "X", description: "Demonstrates the restricted-category block. Not orderable online.", active: true });

  /* vendors, licences, inventory */
  const vendorIds: number[] = [];
  for (const [i, v] of D.VENDORS.entries()) {
    const [u] = await db.insert(users).values({ role: "vendor", name: v.owner, email: `vendor${i + 1}@medical.local`, phone: `91000000${String(i + 10).padStart(2, "0")}`, passwordHash: core.hashPassword("Vendor@123") });
    const [r] = await db.insert(vendors).values({
      userId: u.insertId, businessName: v.name, ownerName: v.owner, phone: `91000000${String(i + 10).padStart(2, "0")}`, email: `vendor${i + 1}@medical.local`,
      address: `${v.name}, ${D.ZONES.find((z) => z.slug === v.zone)!.name}, Lucknow`, lat: String(v.lat), lng: String(v.lng), cityId, zoneId: zoneIds[v.zone]!,
      gstin: `09AAAAA${String(1000 + i)}A1Z${i}`, bankAccountEnc: core.encrypt(`50100${String(123450 + i)}|HDFC0000${String(100 + i)}`),
      openTime: "08:00", closeTime: "22:00", open24x7: v.h24, serviceRadiusKm: "6.00", kycStatus: v.status, avgPrepMins: 6 + (i % 5) * 2,
      rating: money(4.2 + (i % 4) * 0.2), acceptanceRate: money(88 + (i % 6) * 2),
    });
    vendorIds.push(r.insertId);
    await db.insert(vendorLicences).values({ vendorId: r.insertId, type: v.type, licenceNo: `UP-LKO-${v.type === "retail" ? "R" : "W"}-${20240 + i}`, pharmacistName: v.type === "retail" ? `${pick(D.FIRST_NAMES)} ${pick(D.LAST_NAMES)} (fictional)` : null, pharmacistRegNo: v.type === "retail" ? `UPPC-${5000 + i}` : null, validTo: new Date(Date.now() + 700 * 86400000), verified: v.status === "approved" });
    if (v.status !== "approved" || v.type !== "retail") continue;
    for (const p of productIds) {
      if (rnd() > 0.85 && i > 1) continue; // not every pharmacy stocks everything (the two 24x7 stores stock all)
      const price = Math.max(1, Math.round(p.mrp * (0.8 + rnd() * 0.17)));
      const stock = rnd() < 0.05 ? 3 : 20 + Math.floor(rnd() * 80);
      const [inv] = await db.insert(vendorInventory).values({ vendorId: r.insertId, productId: p.id, price: money(price), stock });
      await db.insert(inventoryBatches).values({ inventoryId: inv.insertId, batchNo: `B${String(p.id).padStart(4, "0")}${i}A`, expiry: days(rnd() < 0.06 ? 25 : 200 + Math.floor(rnd() * 500)), qty: stock });
      if (rnd() < 0.03) await db.insert(inventoryBatches).values({ inventoryId: inv.insertId, batchNo: `EXP${p.id}${i}`, expiry: days(-10), qty: 5 }); // expired batch (blocked)
    }
  }

  /* delivery partners */
  const partnerIds: number[] = [];
  for (let i = 0; i < 20; i++) {
    const zone = D.ZONES[i % D.ZONES.length]!;
    const name = `${D.FIRST_NAMES[i]} ${D.LAST_NAMES[i % D.LAST_NAMES.length]}`;
    const [u] = await db.insert(users).values({ role: "delivery", name, email: `rider${i + 1}@medical.local`, phone: `92000000${String(i + 10).padStart(2, "0")}`, passwordHash: core.hashPassword("Rider@123") });
    const approved = i < 17;
    const online = approved && i < 12;
    const [r] = await db.insert(deliveryPartners).values({
      userId: u.insertId, name, phone: `92000000${String(i + 10).padStart(2, "0")}`, email: `rider${i + 1}@medical.local`, vehicleType: pick(["scooter", "motorcycle", "ev", "bicycle"] as const), vehicleNo: `UP32 AB ${1000 + i}`,
      drivingLicenceNo: `UP32-2020-${100000 + i}`, payoutEnc: core.encrypt(`rider${i + 1}@upi`), emergencyContact: `Family contact (fictional) 90000${String(10000 + i)}`,
      cityId, zoneId: zoneIds[zone.slug]!, kycStatus: approved ? "approved" : "pending", online, lastLat: String(zone.lat + (rnd() - 0.5) * 0.01), lastLng: String(zone.lng + (rnd() - 0.5) * 0.01), lastSeenAt: online ? new Date() : null, rating: money(4.3 + rnd() * 0.6),
    });
    partnerIds.push(r.insertId);
  }

  /* payout rules (illustrative demo values — not market rates) */
  await db.insert(payoutRules).values({
    name: "Lucknow standard (demo)", cityId, version: 1, basePay: "20.00", includedKm: "1.00", perKm: "7.00", orderValuePct: "1.00", orderValueCap: "15.00", minPayout: "25.00", maxPayout: "150.00",
    peakMultiplier: "1.20", peakHours: [{ from: "08:00", to: "10:30" }, { from: "18:00", to: "21:30" }], weekendBonus: "5.00", weatherBonus: "10.00", waitingFreeMins: 10, waitingPerMin: "1.00",
    cancellationComp: "15.00", returnComp: "20.00", effectiveFrom: new Date(Date.now() - 30 * 86400000), createdBy: adminId,
  });
  await db.insert(payoutRules).values({
    name: "Global fallback (demo)", version: 1, basePay: "20.00", includedKm: "1.00", perKm: "7.00", orderValuePct: "1.00", orderValueCap: "15.00", minPayout: "25.00",
    peakMultiplier: "1.00", weekendBonus: "0.00", weatherBonus: "0.00", waitingFreeMins: 10, waitingPerMin: "0.00", cancellationComp: "10.00", returnComp: "15.00", effectiveFrom: new Date(Date.now() - 60 * 86400000), createdBy: adminId,
  });
  await db.insert(commissionRules).values([{ scope: "global", pct: "10.00" }, { scope: "lab_booking", pct: "15.00" }]);

  /* coupons & banners */
  await db.insert(coupons).values([
    { code: "WELCOME50", description: "₹50 off on orders above ₹299", type: "flat", value: "50.00", minOrder: "299.00", usageLimit: 1000 },
    { code: "HEALTH10", description: "10% off up to ₹100", type: "percent", value: "10.00", maxDiscount: "100.00", minOrder: "199.00" },
  ]);
  await db.insert(banners).values([
    { title: "Medicines delivered in minutes", subtitle: "From licensed pharmacies near you", cta: "Order now", href: "/medicines", tone: "green", sortOrder: 1 },
    { title: "Full body checkup at home", subtitle: "Sample collection by trained phlebotomists", cta: "Book a test", href: "/health-packages", tone: "teal", sortOrder: 2 },
    { title: "Upload a prescription", subtitle: "A pharmacist verifies it before dispatch", cta: "Upload", href: "/prescriptions/upload", tone: "blue", sortOrder: 3 },
  ]);

  /* labs */
  const testIds = new Map<string, number>();
  for (const t of D.LAB_TESTS) {
    const [name, category, sample, params, mrp, prep, hours, popular] = t;
    const [r] = await db.insert(labTests).values({ slug: slugify(name), name, category, sampleType: sample, parameters: params, mrp: money(mrp), preparation: prep, reportHours: hours, popular, description: `Demo description for ${name}. Your doctor can explain whether this test is right for you.` });
    testIds.set(name, r.insertId);
  }
  for (const [name, includes, mrp] of D.PACKAGES) {
    const params = includes.reduce((sum, t) => sum + (D.LAB_TESTS.find((x) => x[0] === t)?.[3] ?? 1), 0);
    const [r] = await db.insert(labTests).values({ slug: slugify(name), name, category: "Packages", isPackage: true, includes, sampleType: "Blood & Urine", parameters: params, mrp: money(mrp), preparation: "Fasting for 10–12 hours is usually advised", reportHours: 36, popular: true, description: `Demo health package including ${includes.length} tests.` });
    testIds.set(name, r.insertId);
  }
  for (const [i, l] of D.LABS.entries()) {
    const [u] = await db.insert(users).values({ role: "lab", name: l.name, email: `lab${i + 1}@medical.local`, phone: `93000000${String(i + 10).padStart(2, "0")}`, passwordHash: core.hashPassword("Lab@123") });
    const [r] = await db.insert(laboratories).values({ userId: u.insertId, name: l.name, slug: slugify(l.name), accreditation: l.accreditation, licenceNo: `UP-CE-${3000 + i}`, address: `${l.name}, Lucknow`, lat: String(l.lat), lng: String(l.lng), cityId, kycStatus: "approved", rating: money(4.2 + (i % 4) * 0.2) });
    for (const [tname, tid] of testIds) {
      if (rnd() < 0.15 && i > 0) continue;
      const base = D.LAB_TESTS.find((x) => x[0] === tname)?.[4] ?? D.PACKAGES.find((x) => x[0] === tname)?.[2] ?? 500;
      await db.insert(labTestPrices).values({ labId: r.insertId, testId: tid, price: money(Math.round(base * (0.7 + rnd() * 0.25))) });
    }
  }

  /* doctors */
  const specIds: number[] = [];
  for (const sp of D.SPECIALIZATIONS) specIds.push((await db.insert(specializations).values({ name: sp, slug: slugify(sp) }))[0].insertId);
  const slots = ["10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "17:00", "17:30", "18:00", "18:30", "19:00"];
  for (let i = 0; i < 20; i++) {
    const name = `Dr. ${pick(["Anjali", "Rajesh", "Kavita", "Sameer", "Nidhi", "Alok", "Shalini", "Prakash", "Ritu", "Manish"])} ${pick(D.LAST_NAMES)}`;
    const spec = i % specIds.length;
    const zone = D.ZONES[i % D.ZONES.length]!;
    const userId = i < 3 ? (await db.insert(users).values({ role: "doctor", name, email: `doctor${i + 1}@medical.local`, passwordHash: core.hashPassword("Doctor@123") }))[0].insertId : null;
    const verified = i < 18;
    await db.insert(doctors).values({
      userId, slug: `${slugify(name)}-${slugify(D.SPECIALIZATIONS[spec]!)}-${i + 1}`, name, specializationId: specIds[spec]!, qualifications: spec === 8 ? "BDS, MDS (demo)" : "MBBS, MD (demo)",
      registrationNo: `UPMC-DEMO-${40000 + i}`, experienceYears: 4 + ((i * 3) % 22), clinicName: `${zone.name} ${pick(["Clinic", "Care Centre", "Polyclinic", "Health Clinic"])} (Demo)`,
      clinicAddress: `${10 + i} Main Road, ${zone.name}, Lucknow`, clinicPhone: `0522-40${String(10000 + i)}`, lat: String(zone.lat + (rnd() - 0.5) * 0.01), lng: String(zone.lng + (rnd() - 0.5) * 0.01), cityId,
      fee: money(300 + (i % 6) * 100), languages: pick(["Hindi, English", "Hindi, English, Urdu", "Hindi, English, Punjabi"]),
      about: "Fictional demonstration profile. Not a real doctor.", schedule: { "1": slots, "2": slots, "3": slots, "4": slots, "5": slots, "6": slots.slice(0, 6) },
      verificationStatus: verified ? "verified" : "pending", published: verified,
    });
  }

  /* blog */
  const bcIds = new Map<string, number>();
  for (const c of D.BLOG_CATEGORIES) bcIds.set(c, (await db.insert(blogCategories).values({ name: c, slug: slugify(c) }))[0].insertId);
  for (const [i, [cat, title, excerpt]] of D.POSTS.entries()) {
    const body = `<p><strong>Demo article:</strong> this placeholder content is for layout testing only. It is not medical advice and must be replaced with professionally written, medically reviewed content before launch.</p><p>${excerpt}</p><h2>Key points</h2><ul><li>Everyone's health needs are different.</li><li>Keep a record of your questions and share them with your doctor.</li><li>Seek urgent care for severe or sudden symptoms.</li></ul><p>If you have concerns about your health, please consult a qualified healthcare professional.</p>`;
    await db.insert(blogPosts).values({
      slug: slugify(title), title, excerpt, body, categoryId: bcIds.get(cat)!, tags: slugify(cat), authorName: "Editorial Team (demo)", authorBio: "Fictional author for demonstration.",
      reviewerName: "Demo Medical Reviewer (fictional)", reviewerCredentials: "MBBS (demo placeholder)", status: i < 14 ? "published" : "in_review",
      publishAt: new Date(Date.now() - (15 - i) * 86400000), medicallyReviewedAt: i < 14 ? new Date() : null, nextReviewDate: days(365), seoTitle: title, seoDescription: excerpt, createdBy: adminId,
    });
  }

  /* legal drafts */
  const legal = [
    ["privacy-policy", "Privacy Policy"], ["terms", "Terms & Conditions"], ["refund-policy", "Refund & Cancellation Policy"], ["prescription-policy", "Prescription Policy"],
    ["vendor-agreement", "Vendor Agreement"], ["delivery-partner-agreement", "Delivery Partner Agreement"], ["grievance", "Grievance Redressal"],
  ];
  for (const [slug, title] of legal)
    await db.insert(legalDocuments).values({ slug: slug!, title: title!, body: `<p><strong>DRAFT — requires professional legal review before production launch.</strong></p><p>This ${title} is a placeholder outline prepared for development. It must be drafted and approved by qualified legal counsel with reference to the Drugs and Cosmetics Act and Rules, the Digital Personal Data Protection Act, the Consumer Protection (E-Commerce) Rules, GST law and other applicable regulations.</p>` });

  /* prescriptions & sample orders via the real engine */
  const { saveFile } = core;
  const pdf = Buffer.from("%PDF-1.4\n% demo prescription placeholder\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
  const otc = (await db.select({ id: products.id }).from(products).where(and(eq(products.rxRequired, false), eq(products.restricted, false))).limit(60)).map((p) => p.id);
  const rxIds = (await db.select({ id: products.id }).from(products).where(and(eq(products.rxRequired, true), eq(products.restricted, false))).limit(10)).map((p) => p.id);
  const flows: { c: number; items: number[]; finish: "delivered" | "accepted" | "awaiting" | "rx" }[] = [
    { c: 0, items: [otc[0]!, otc[5]!], finish: "delivered" },
    { c: 1, items: [otc[2]!, otc[9]!, otc[14]!], finish: "delivered" },
    { c: 3, items: [otc[3]!], finish: "delivered" },
    { c: 0, items: [otc[20]!, otc[21]!], finish: "delivered" },
    { c: 1, items: [otc[7]!], finish: "accepted" },
    { c: 3, items: [otc[11]!, otc[12]!], finish: "awaiting" },
    { c: 0, items: [rxIds[0]!, otc[1]!], finish: "rx" },
  ];
  let made = 0;
  for (const f of flows) {
    try {
      const cust = customers[f.c]!;
      let prescriptionId: number | null = null;
      if (f.finish === "rx") {
        const key = await saveFile("prescriptions", pdf, "pdf");
        prescriptionId = (await db.insert(prescriptions).values({ userId: cust.userId, storageKey: key, mime: "application/pdf", patientName: "Aditi Sharma", doctorName: "Dr. Demo (fictional)" }))[0].insertId;
      }
      const placed = await core.placeOrder({ userId: cust.userId, addressId: cust.addressId, items: f.items.map((id) => ({ productId: id, qty: 1 + (made % 2) })), paymentMethod: "cod", prescriptionId });
      made++;
      if (f.finish === "awaiting" || f.finish === "rx") continue;
      const [vo] = await db.execute(sql`SELECT va.id, v.user_id AS vendorUser FROM vendor_assignments va JOIN vendors v ON v.id = va.vendor_id WHERE va.order_id = ${placed.orderId} AND va.status = 'offered' LIMIT 1`) as unknown as [{ id: number; vendorUser: number }[]];
      const offer = vo[0];
      if (!offer) continue;
      await core.vendorRespond(offer.vendorUser, offer.id, true);
      if (f.finish === "accepted") continue;
      await core.vendorUpdateStatus(offer.vendorUser, placed.orderId, "ready_for_pickup");
      const [da] = await db.execute(sql`SELECT da.id, dp.user_id AS partnerUser FROM delivery_assignments da JOIN delivery_partners dp ON dp.id = da.partner_id WHERE da.order_id = ${placed.orderId} AND da.status = 'offered' LIMIT 1`) as unknown as [{ id: number; partnerUser: number }[]];
      const d = da[0];
      if (!d) continue;
      await core.partnerRespond(d.partnerUser, d.id, true);
      const [o] = await db.execute(sql`SELECT pickup_otp, delivery_otp FROM orders WHERE id = ${placed.orderId}`) as unknown as [{ pickup_otp: string; delivery_otp: string }[]];
      await core.partnerAdvance(d.partnerUser, placed.orderId, "going_to_pickup");
      await core.partnerAdvance(d.partnerUser, placed.orderId, "arrived_at_pharmacy");
      await core.partnerAdvance(d.partnerUser, placed.orderId, "pickup", { otp: o[0]!.pickup_otp });
      await core.partnerAdvance(d.partnerUser, placed.orderId, "deliver", { otp: o[0]!.delivery_otp });
    } catch (e) {
      console.warn("sample order skipped:", (e as Error).message);
    }
  }
  // Put the riders used in sample deliveries back online for the demo.
  await db.update(deliveryPartners).set({ online: true, lastSeenAt: new Date() }).where(and(eq(deliveryPartners.kycStatus, "approved"), inArray(deliveryPartners.id, partnerIds.slice(0, 12))));

  console.log(`Seeded: ${productIds.length} products, ${vendorIds.length} vendors, ${partnerIds.length} partners, ${D.LABS.length} labs, ${D.LAB_TESTS.length} tests, ${D.PACKAGES.length} packages, 20 doctors, ${D.POSTS.length} articles, ${made} sample orders.`);
  console.log(`Admin TOTP secret (demo): ${adminTotp} — current code: ${core.totp(adminTotp)}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
    process.exit(process.exitCode ?? 0); // queues/redis keep handles open
  });
