import { route } from "@/lib/api";
import { cleanHtml } from "@/lib/sanitize";
import {
  addDoctor, allowDoctorCalls, AppError, assignPartner, assignVendor, audit, badRequest, invalidate, calculatePayout, can, cancelOrder, clearSettingsCache, completeRefund, conflict, DEFAULT_SETTINGS, getSetting, markOrderPaid, productsChanged, OWN_EDITOR_KEYS, expireVendorOffer, forbidden, notFound,
  refundOrder, reviewPrescription, runRefillReminders, setRefillDiscount, searchPartner, setSetting, settleParty, transitionPost, type AppSettings, type Permission, type PayoutRule,
} from "@medical/core";
import { blogPostSchema, categorySchema, deliveryRulesSchema, homeSchema, imagePath, newDoctorSchema, operationsSchema, payoutRuleSchema, payoutSimSchema, rxReviewSchema, sitePath, spinSchema, storefrontSchema, toneSchema } from "@medical/validation";
import {
  banners, blogPosts, categories, cities, coupons, db, deliveryPartners, doctors, laboratories, orders, payoutRules, products, supportTickets, users, servicePincodes, vendorAssignments, vendorLicences, vendors, zones, SECTION, sections, vendorInventory,
} from "@medical/database";
import { and, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { z, type ZodType } from "zod";

const id = z.number().int().positive();
const kyc = z.enum(["approved", "rejected", "suspended", "pending"]);
const money = (n: number | null | undefined) => (n === null || n === undefined ? null : n.toFixed(2));

/** Saves or clears (empty url) one picture override. */
async function setImage(key: string, url: string) {
  clearSettingsCache();
  const images = { ...(await getSetting("images")) };
  if (url) images[key] = url;
  else delete images[key];
  await setSetting("images", images);
}

type Handler<S extends ZodType> = { perm: Permission; schema: S; run: (b: z.infer<S>, actor: { id: number; role: "admin" | "support" }) => Promise<unknown> };

/** Empty, or an https address on the network's own site. */
const socialUrl = (...hosts: string[]) =>
  z.string().trim().max(300).refine((v) => {
    if (!v) return true;
    const u = URL.canParse(v) ? new URL(v) : null;
    return u?.protocol === "https:" && hosts.some((x) => u.hostname === x || u.hostname.endsWith(`.${x}`));
  }, `Enter the full link, for example https://www.${hosts[0]}/yourpage`);

const pinCode = z.string().regex(/^\d{6}$/, "Enter a 6-digit PIN code");
const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "area";
/** Delivery areas changed: forget what was worked out with the old ones. */
const areasChanged = () => Promise.all([invalidate("svc"), invalidate("area"), invalidate("nearby")]);

const h = <S extends ZodType>(perm: Permission, schema: S, run: Handler<S>["run"]): Handler<S> => ({ perm, schema, run });

/** Admin & support operations. Each action declares its permission; every call is audit-logged. */
const ACTIONS: Record<string, Handler<ZodType>> = {
  "vendor.kyc": h("vendors.verify", z.object({ vendorId: id, status: kyc, note: z.string().max(255).optional() }), async (b) => {
    await db.update(vendors).set({ kycStatus: b.status, kycNote: b.note ?? null }).where(eq(vendors.id, b.vendorId));
    if (b.status === "approved") await db.update(vendorLicences).set({ verified: true }).where(eq(vendorLicences.vendorId, b.vendorId));
  }),
  "vendor.section": h("vendors.verify", z.object({ vendorId: id, sectionId: id }), async (b) => {
    const [s] = await db.select({ id: sections.id }).from(sections).where(eq(sections.id, b.sectionId)).limit(1);
    if (!s) throw badRequest("Choose a section");
    const [other] = await db.select({ id: vendorInventory.id }).from(vendorInventory).innerJoin(products, eq(products.id, vendorInventory.productId)).where(and(eq(vendorInventory.vendorId, b.vendorId), ne(products.sectionId, b.sectionId))).limit(1);
    if (other) throw conflict("This store already sells items of its present section, so it can't be moved");
    await db.update(vendors).set({ sectionId: b.sectionId }).where(eq(vendors.id, b.vendorId));
    await areasChanged();
  }),
  "vendor.commission": h("finance.settle", z.object({ vendorId: id, pct: z.number().min(0).max(50).nullable() }), async (b) => {
    await db.update(vendors).set({ commissionPct: money(b.pct) }).where(eq(vendors.id, b.vendorId));
  }),
  "partner.kyc": h("partners.verify", z.object({ partnerId: id, status: kyc }), async (b) => {
    await db.update(deliveryPartners).set({ kycStatus: b.status, ...(b.status !== "approved" ? { online: false } : {}) }).where(eq(deliveryPartners.id, b.partnerId));
  }),
  "lab.kyc": h("labs.verify", z.object({ labId: id, status: kyc }), async (b) => {
    await db.update(laboratories).set({ kycStatus: b.status }).where(eq(laboratories.id, b.labId));
  }),
  "doctor.verify": h("doctors.verify", z.object({ doctorId: id, status: z.enum(["verified", "rejected", "pending"]), publish: z.boolean() }), async (b) => {
    if (b.publish && b.status !== "verified") throw badRequest("Only verified profiles can be published");
    await db.update(doctors).set({ verificationStatus: b.status, published: b.publish }).where(eq(doctors.id, b.doctorId));
  }),
  "doctor.add": h("doctors.verify", newDoctorSchema, async (b) => addDoctor(b)),
  "doctor.calls": h("doctors.verify", z.object({ doctorId: id, allowed: z.boolean() }), async (b) => allowDoctorCalls(b.doctorId, b.allowed)),
  "rx.review": h("prescriptions.review", z.object({ prescriptionId: id, decision: rxReviewSchema.shape.action, reason: rxReviewSchema.shape.reason }), async (b, a) => reviewPrescription(a, b.prescriptionId, b.decision, b.reason)),
  "order.cancel": h("orders.manage", z.object({ orderId: id, reason: z.string().min(3).max(200) }), async (b, a) => cancelOrder(a, b.orderId, b.reason)),
  "order.refund": h("orders.manage", z.object({ orderId: id, amount: z.number().positive().optional(), reason: z.string().min(3).max(200) }), async (b, a) => {
    const [o] = await db.select({ total: orders.total }).from(orders).where(eq(orders.id, b.orderId)).limit(1);
    if (!o) throw notFound();
    if (b.amount && b.amount > Number(o.total)) throw badRequest("Refund exceeds order total");
    const r = await refundOrder(a, b.orderId, b.amount?.toFixed(2) ?? null, b.reason);
    if (!r) throw badRequest("No captured online payment to refund (COD orders are refunded offline)");
    return r;
  }),
  "refund.sent": h("orders.manage", z.object({ refundId: id, reason: z.string().trim().min(3).max(60) }), async (b, a) => completeRefund(a, b.refundId, b.reason)),
  "order.mark_paid": h("orders.manage", z.object({ orderId: id, reason: z.string().max(200).optional() }), async (b, a) => {
    return markOrderPaid(a, b.orderId, b.reason);
  }),
  "order.reassign_vendor": h("orders.manage", z.object({ orderId: id }), async (b) => {
    const [va] = await db.select().from(vendorAssignments).where(and(eq(vendorAssignments.orderId, b.orderId), eq(vendorAssignments.status, "offered"))).limit(1);
    if (!va) throw conflict("No open pharmacy offer for this order");
    await db.update(vendorAssignments).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(vendorAssignments.id, va.id));
    await expireVendorOffer(va.id);
  }),
  "order.search_partner": h("orders.manage", z.object({ orderId: id }), async (b) => {
    const asked = await searchPartner(b.orderId, { retry: true });
    if (asked === null) throw conflict("Riders have already been asked for this order");
    if (!asked) throw conflict("No rider is free nearby. Choose one yourself, or try again later");
    return { asked };
  }),
  "order.assign_vendor": h("orders.manage", z.object({ orderId: id, vendorId: id, accepted: z.boolean() }), async (b, a) => assignVendor(a, b.orderId, b.vendorId, b.accepted)),
  "order.assign_partner": h("orders.manage", z.object({ orderId: id, partnerId: id }), async (b, a) => assignPartner(a, b.orderId, b.partnerId)),
  "delivery.save": h("settings.manage", deliveryRulesSchema, async (b) => {
    clearSettingsCache();
    const [checkout, service, assignment] = await Promise.all([getSetting("checkout"), getSetting("service"), getSetting("assignment")]);
    await setSetting("checkout", { ...checkout, ...b.checkout });
    await setSetting("service", { ...service, ...b.service });
    await setSetting("assignment", { ...assignment, ...b.assignment });
    clearSettingsCache();
    await areasChanged();
  }),
  "product.update": h("catalog.manage", z.object({ productId: id, restricted: z.boolean().optional(), active: z.boolean().optional(), verified: z.boolean().optional(), reviewer: z.string().max(120).optional() }), async (b) => {
    await db.update(products).set({ ...(b.restricted !== undefined ? { restricted: b.restricted } : {}), ...(b.active !== undefined ? { active: b.active } : {}), ...(b.verified !== undefined ? { verified: b.verified, reviewedBy: b.verified ? (b.reviewer ?? "Admin") : null, reviewedAt: b.verified ? new Date() : null } : {}) }).where(eq(products.id, b.productId));
    await productsChanged([b.productId]);
  }),
  "category.commission": h("finance.settle", z.object({ categoryId: id, pct: z.number().min(0).max(50).nullable() }), async (b) => {
    await db.update(categories).set({ commissionPct: money(b.pct) }).where(eq(categories.id, b.categoryId));
  }),
  "payout.create": h("payouts.configure", payoutRuleSchema, async (b, a) => {
    // New version: close the currently active rule with the same scope; past assignments keep their snapshot.
    const scope = and(b.cityId ? eq(payoutRules.cityId, b.cityId) : isNull(payoutRules.cityId), b.zoneId ? eq(payoutRules.zoneId, b.zoneId) : isNull(payoutRules.zoneId), eq(payoutRules.active, true));
    const [prev] = await db.select().from(payoutRules).where(scope).orderBy(desc(payoutRules.version)).limit(1);
    const from = b.effectiveFrom ? new Date(b.effectiveFrom) : new Date();
    if (prev) await db.update(payoutRules).set({ effectiveTo: from }).where(eq(payoutRules.id, prev.id));
    const [r] = await db.insert(payoutRules).values({
      name: b.name, cityId: b.cityId ?? null, zoneId: b.zoneId ?? null, version: (prev?.version ?? 0) + 1, basePay: b.basePay.toFixed(2), includedKm: b.includedKm.toFixed(2), perKm: b.perKm.toFixed(2),
      distanceSlabs: b.distanceSlabs ?? null, orderValuePct: b.orderValuePct.toFixed(2), orderValueCap: money(b.orderValueCap), orderValueSlabs: b.orderValueSlabs ?? null, minPayout: b.minPayout.toFixed(2),
      maxPayout: money(b.maxPayout), peakMultiplier: b.peakMultiplier.toFixed(2), peakHours: b.peakHours ?? null, weekendBonus: b.weekendBonus.toFixed(2), weatherBonus: b.weatherBonus.toFixed(2),
      waitingFreeMins: b.waitingFreeMins, waitingPerMin: b.waitingPerMin.toFixed(2), cancellationComp: b.cancellationComp.toFixed(2), returnComp: b.returnComp.toFixed(2), effectiveFrom: from, createdBy: a.id,
    });
    return { id: r.insertId, version: (prev?.version ?? 0) + 1 };
  }),
  "payout.simulate": h("payouts.configure", payoutSimSchema, async (b) => {
    let rule: PayoutRule;
    if (b.ruleId) {
      const [r] = await db.select().from(payoutRules).where(eq(payoutRules.id, b.ruleId)).limit(1);
      if (!r) throw notFound();
      rule = r as unknown as PayoutRule;
    } else {
      const s = (n: number | null | undefined, d = 0) => (n ?? d).toFixed(2);
      rule = { name: b.name ?? "Draft", version: 0, basePay: s(b.basePay), includedKm: s(b.includedKm), perKm: s(b.perKm), orderValuePct: s(b.orderValuePct), orderValueCap: b.orderValueCap ? s(b.orderValueCap) : null, minPayout: s(b.minPayout), maxPayout: b.maxPayout ? s(b.maxPayout) : null, peakMultiplier: s(b.peakMultiplier, 1), peakHours: b.peakHours ?? null, weekendBonus: s(b.weekendBonus), weatherBonus: s(b.weatherBonus), waitingFreeMins: b.waitingFreeMins ?? 0, waitingPerMin: s(b.waitingPerMin), cancellationComp: s(b.cancellationComp), returnComp: s(b.returnComp), distanceSlabs: b.distanceSlabs ?? null, orderValueSlabs: b.orderValueSlabs ?? null };
    }
    return calculatePayout(rule, { pickupKm: b.pickupKm, dropKm: b.dropKm, orderValue: b.orderValue, waitingMins: b.waitingMins, at: b.at ? new Date(b.at) : new Date(), badWeather: b.badWeather, tip: b.tip });
  }),
  "setting.update": h("settings.manage", z.object({ key: z.enum(Object.keys(DEFAULT_SETTINGS) as [keyof AppSettings, ...(keyof AppSettings)[]]).refine((k) => !OWN_EDITOR_KEYS.some((s) => s === k), "This setting has its own page in Admin"), value: z.record(z.string(), z.unknown()) }), async (b) => {
    const merged = { ...(DEFAULT_SETTINGS[b.key] as object), ...b.value } as AppSettings[typeof b.key];
    await setSetting(b.key, merged);
    clearSettingsCache();
  }),
  "zone.save": h("settings.manage", z.object({ id: id.optional(), cityId: id, name: z.string().trim().min(2).max(80), lat: latitude, lng: longitude, radiusKm: z.number().min(0.5).max(20), maxRadiusKm: z.number().min(0.5).max(20).nullable(), active: z.boolean() }), async (b) => {
    const v = { name: b.name, centerLat: String(b.lat), centerLng: String(b.lng), radiusKm: b.radiusKm.toFixed(2), maxRadiusKm: money(b.maxRadiusKm), active: b.active };
    if (b.id) await db.update(zones).set(v).where(eq(zones.id, b.id));
    else {
      const slug = slugOf(b.name);
      const [same] = await db.select({ id: zones.id }).from(zones).where(and(eq(zones.cityId, b.cityId), eq(zones.slug, slug))).limit(1);
      if (same) throw badRequest("This city already has a zone with this name");
      await db.insert(zones).values({ ...v, cityId: b.cityId, slug });
    }
    await areasChanged();
  }),
  "pincode.save": h("settings.manage", z.object({ rows: z.array(z.object({ pincode: pinCode, areaName: z.string().trim().min(2, "Enter an area name").max(120), cityId: id.nullable(), newCity: z.object({ name: z.string().trim().min(2).max(80), state: z.string().trim().min(2).max(80) }).optional(), zoneId: id.nullable(), lat: latitude, lng: longitude, active: z.boolean() })).min(1).max(50) }), async (b) => {
    const zoneRows = await db.select({ id: zones.id, cityId: zones.cityId }).from(zones);
    for (const r of b.rows) {
      if (!r.cityId && !r.newCity) throw badRequest(`Choose a city for ${r.pincode}`);
      if (r.zoneId && zoneRows.find((x) => x.id === r.zoneId)?.cityId !== r.cityId) throw badRequest(`The zone of ${r.pincode} is in another city`);
    }
    await db.transaction(async (tx) => {
      for (const r of b.rows) {
        let cityId = r.cityId;
        if (!cityId) {
          const slug = slugOf(r.newCity!.name);
          const [known] = await tx.select({ id: cities.id }).from(cities).where(eq(cities.slug, slug)).limit(1);
          cityId = known?.id ?? (await tx.insert(cities).values({ name: r.newCity!.name, slug, state: r.newCity!.state, lat: String(r.lat), lng: String(r.lng) }))[0].insertId;
        }
        const v = { areaName: r.areaName, cityId, zoneId: r.zoneId, lat: String(r.lat), lng: String(r.lng), active: r.active };
        await tx.insert(servicePincodes).values({ pincode: r.pincode, ...v }).onDuplicateKeyUpdate({ set: v });
      }
    });
    await areasChanged();
    return { saved: b.rows.length };
  }),
  "pincode.update": h("settings.manage", z.object({ pincodes: z.array(pinCode).min(1).max(500), active: z.boolean().optional(), zoneId: id.nullable().optional() }), async (b) => {
    if (b.zoneId) {
      const [zone] = await db.select({ cityId: zones.cityId }).from(zones).where(eq(zones.id, b.zoneId)).limit(1);
      if (!zone) throw notFound("Zone not found");
      const elsewhere = await db.select({ pincode: servicePincodes.pincode }).from(servicePincodes).where(and(inArray(servicePincodes.pincode, b.pincodes), ne(servicePincodes.cityId, zone.cityId))).limit(3);
      if (elsewhere.length) throw badRequest(`${elsewhere.map((r) => r.pincode).join(", ")}: this zone is in another city`);
    }
    if (b.active === undefined && b.zoneId === undefined) return;
    await db.update(servicePincodes).set({ ...(b.active === undefined ? {} : { active: b.active }), ...(b.zoneId === undefined ? {} : { zoneId: b.zoneId }) }).where(inArray(servicePincodes.pincode, b.pincodes));
    await areasChanged();
  }),
  "pincode.delete": h("settings.manage", z.object({ pincode: pinCode }), async (b) => {
    await db.delete(servicePincodes).where(eq(servicePincodes.pincode, b.pincode));
    await areasChanged();
  }),
  "city.update": h("settings.manage", z.object({ cityId: id, maxRadiusKm: z.number().min(0.5).max(30).nullable(), active: z.boolean() }), async (b) => {
    await db.update(cities).set({ maxRadiusKm: money(b.maxRadiusKm), active: b.active }).where(eq(cities.id, b.cityId));
    await areasChanged();
  }),
  settle: h("finance.settle", z.object({ partyType: z.enum(["vendor", "delivery"]), partyId: id }), async (b, a) => (await settleParty(a, b.partyType, b.partyId)) ?? { amount: "0.00" }),
  "coupon.upsert": h("coupons.manage", z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,30}$/), description: z.string().max(160), type: z.enum(["percent", "flat"]), value: z.number().positive(), maxDiscount: z.number().positive().nullable().optional(), minOrder: z.number().min(0), usageLimit: z.number().int().positive().nullable().optional(), active: z.boolean() }), async (b) => {
    const v = { description: b.description, type: b.type, value: b.value.toFixed(2), maxDiscount: money(b.maxDiscount), minOrder: b.minOrder.toFixed(2), usageLimit: b.usageLimit ?? null, active: b.active };
    await db.insert(coupons).values({ code: b.code, ...v }).onDuplicateKeyUpdate({ set: v });
    await invalidate("coupons:");
  }),
  "banner.upsert": h("coupons.manage", z.object({ id: id.optional(), title: z.string().max(120), subtitle: z.string().max(200).optional(), cta: z.string().max(40).optional(), href: sitePath, tone: toneSchema, sortOrder: z.number().int(), active: z.boolean(), image: imagePath.optional() }), async (b) => {
    const v = { title: b.title, subtitle: b.subtitle ?? null, cta: b.cta ?? null, href: b.href, tone: b.tone, sortOrder: b.sortOrder, active: b.active };
    let bannerId = b.id;
    if (bannerId) await db.update(banners).set(v).where(eq(banners.id, bannerId));
    else bannerId = (await db.insert(banners).values(v))[0].insertId;
    if (b.image !== undefined) await setImage(`banner:${bannerId}`, b.image);
    await invalidate("banners:");
    return { id: bannerId };
  }),
  "banner.delete": h("coupons.manage", z.object({ id }), async (b) => {
    await db.delete(banners).where(eq(banners.id, b.id));
    await setImage(`banner:${b.id}`, "");
    await invalidate("banners:");
  }),
  "storefront.save": h("coupons.manage", storefrontSchema, async (b) => {
    await setSetting("storefront", b);
  }),
  "operations.save": h("orders.manage", operationsSchema, async (b) => {
    await setSetting("operations", b);
  }),
  "social.save": h("settings.manage", z.object({ facebook: socialUrl("facebook.com", "fb.com"), instagram: socialUrl("instagram.com"), snapchat: socialUrl("snapchat.com"), linkedin: socialUrl("linkedin.com") }), async (b) => {
    await setSetting("social", b);
  }),
  "otp.save": h("settings.manage", z.object({ mode: z.enum(["test", "live"]), provider: z.enum(["fast2sms", "msg91", "whatsapp", "openwa"]), googleEnabled: z.boolean().optional() }), async (b) => {
    await setSetting("otp", b);
  }),
  "payments.save": h("settings.manage", z.object({
    mode: z.enum(["dev", "live"]),
    provider: z.enum(["upi_direct", "razorpay"]),
    upiId: z.string().trim().max(100).refine((v) => !v || /^[\w.\-]{2,}@[\w.\-]{2,}$/i.test(v), "Enter a valid UPI ID like yourname@ybl"),
    upiName: z.string().trim().min(1).max(60),
  }), async (b) => {
    await setSetting("payments", b);
  }),
  "refills.save": h("coupons.manage", z.object({ enabled: z.boolean(), daysBefore: z.number().int().min(1).max(15), lastDaysBefore: z.number().int().min(0).max(14) }).refine((s) => s.lastDaysBefore < s.daysBefore, "The last reminder must be closer to the finish date than the first"), async (b) => {
    await setSetting("refills", b);
  }),
  "refills.discount": h("coupons.manage", z.object({ userId: id, pct: z.number().min(0).max(50) }), async (b) => {
    await setRefillDiscount(b.userId, b.pct);
  }),
  "refills.run": h("coupons.manage", z.object({}), async () => runRefillReminders()),
  "spin.save": h("coupons.manage", spinSchema, async (b) => {
    clearSettingsCache();
    const before = await getSetting("spin");
    await setSetting("spin", { ...b, since: b.enabled && !(before.enabled && before.since) ? new Date().toISOString() : before.since });
  }),
  "home.save": h("coupons.manage", homeSchema, async (b) => {
    await setSetting("home", b);
  }),
  "image.set": h("coupons.manage", z.object({ key: z.string().regex(/^(lab|specialty|article|package|offer):[a-z0-9-]{1,160}$/), url: imagePath }), async (b) => setImage(b.key, b.url)),
  "category.save": h("catalog.manage", categorySchema, async (b) => {
    if (b.parentId && b.parentId === b.id) throw badRequest("A category cannot be its own parent");
    const v = { name: b.name, color: b.color, sortOrder: b.sortOrder, parentId: b.parentId };
    const [parent] = b.parentId ? await db.select({ sectionId: categories.sectionId }).from(categories).where(eq(categories.id, b.parentId)).limit(1) : [];
    let slug = b.slug;
    if (b.id) {
      // The address of an existing category never changes, so links and search results keep working.
      const [c] = await db.select({ slug: categories.slug, sectionId: categories.sectionId }).from(categories).where(eq(categories.id, b.id)).limit(1);
      if (!c) throw notFound();
      if (parent && parent.sectionId !== c.sectionId) throw badRequest("The main category is in another section");
      slug = c.slug;
      await db.update(categories).set(v).where(eq(categories.id, b.id));
    } else {
      const [dup] = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, slug)).limit(1);
      if (dup) throw conflict("A category with this address already exists");
      await db.insert(categories).values({ ...v, slug, icon: "pill", sectionId: parent?.sectionId ?? b.sectionId ?? SECTION.medicine });
    }
    await setImage(`category:${slug}`, b.image);
    await invalidate("categories");
  }),
  "post.cover": h("cms.write", z.object({ postId: id, imageUrl: imagePath }), async (b) => {
    // Only the picture changes, so the article keeps its review status.
    await db.update(blogPosts).set({ imageUrl: b.imageUrl || null }).where(eq(blogPosts.id, b.postId));
    await invalidate("posts");
  }),
  "post.save": h("cms.write", blogPostSchema.extend({ id: id.optional() }), async (b, a) => {
    const v = { title: b.title, slug: b.slug, excerpt: b.excerpt, body: cleanHtml(b.body), categoryId: b.categoryId, tags: b.tags ?? null, imageUrl: b.imageUrl || null, authorName: b.authorName, seoTitle: b.seoTitle ?? null, seoDescription: b.seoDescription ?? null, publishAt: b.publishAt ? new Date(b.publishAt) : null, isDemo: false };
    if (b.id) {
      // Editing content sends it back through medical review.
      await db.update(blogPosts).set({ ...v, status: "draft", medicallyReviewedAt: null }).where(eq(blogPosts.id, b.id));
      return { id: b.id };
    }
    const [r] = await db.insert(blogPosts).values({ ...v, status: "draft", createdBy: a.id });
    return { id: r.insertId };
  }),
  "post.transition": h("cms.write", z.object({ postId: id, to: z.enum(["in_review", "approved", "published", "draft", "archived"]), reviewerName: z.string().max(120).optional(), reason: z.string().max(120).optional(), reviewerCredentials: z.string().max(160).optional() }), async (b, a) => {
    const name = b.reviewerName ?? b.reason;
    return transitionPost(a, b.postId, b.to, name ? { name, credentials: b.reviewerCredentials ?? "" } : undefined);
  }),
  "ticket.update": h("support.handle", z.object({ ticketId: id, status: z.enum(["open", "in_progress", "resolved", "closed"]), resolution: z.string().max(500).optional() }), async (b, a) => {
    await db.update(supportTickets).set({ status: b.status, resolution: b.resolution ?? null, assignedTo: a.id }).where(eq(supportTickets.id, b.ticketId));
  }),
  "user.status": h("users.manage", z.object({ userId: id, status: z.enum(["active", "suspended", "deleted"]) }), async (b, a) => {
    if (b.userId === a.id) throw badRequest("You cannot change your own status");
    await db.update(users).set({ status: b.status, ...(b.status === "deleted" ? { name: "Deleted user", email: null, phone: null } : {}) }).where(eq(users.id, b.userId));
  }),
};

export const POST = route({ roles: ["admin", "support"] }, async ({ req, user, ip }) => {
  const raw = (await req.json().catch(() => ({}))) as { action?: string } & Record<string, unknown>;
  const a = ACTIONS[raw.action ?? ""];
  if (!a) throw notFound("Unknown action");
  if (!can(user!.role, a.perm)) throw forbidden();
  const { action, ...rest } = raw;
  const parsed = a.schema.safeParse(rest);
  if (!parsed.success) throw new AppError(400, "validation", parsed.error.issues[0]?.message ?? "Invalid input");
  const result = await a.run(parsed.data, { id: user!.id, role: user!.role as "admin" | "support" });
  if (action !== "payout.simulate") await audit({ id: user!.id, role: user!.role }, `admin.${action}`, action!.split(".")[0]!, null, rest, ip);
  return result ?? { ok: true };
});
