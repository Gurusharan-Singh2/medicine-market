import { z } from "zod";

export const phone = z.string().trim().regex(/^(\+?91)?[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number");
export const email = z.string().trim().toLowerCase().email("Enter a valid email");
export const latLng = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) });
const id = z.coerce.number().int().positive();
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const timeStr = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");
const shortText = (max: number) => z.string().trim().min(1).max(max);

export const otpRequestSchema = z.object({ target: z.union([phone, email]) });
export const otpVerifySchema = z.object({ target: z.union([phone, email]), code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code") });
export const passwordLoginSchema = z.object({ email: z.union([email, phone], "Enter a valid email or mobile number"), portal: z.enum(["admin", "vendor", "delivery", "lab", "doctor"]).optional(), password: z.string().min(6).max(200), totp: z.string().regex(/^\d{6}$/).optional() });

export const addressSchema = z.object({
  label: z.string().trim().max(40).default("Home"),
  recipientName: shortText(120),
  phone,
  line1: shortText(255),
  line2: z.string().trim().max(255).optional().nullable(),
  landmark: z.string().trim().max(120).optional().nullable(),
  city: shortText(80),
  pincode: z.string().regex(/^\d{6}$/, "Enter a 6-digit PIN code"),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  isDefault: z.boolean().optional(),
});

export const cartItemSchema = z.object({ productId: id, qty: z.coerce.number().int().min(0).max(10) });
export const cartSyncSchema = z.object({ items: z.array(cartItemSchema).max(50) });

export const quoteSchema = z.object({
  items: z.array(z.object({ productId: id, qty: z.coerce.number().int().min(1).max(10) })).max(50),
  lat: z.coerce.number().optional(),
  lng: z.coerce.number().optional(),
  couponCode: z.string().trim().max(30).optional().nullable(),
  tip: z.coerce.number().min(0).max(200).optional(),
  donate: z.boolean().optional(),
  /** Spin gifts the customer keeps for another order. */
  laterGiftIds: z.array(id).max(50).optional(),
});

/** Choices for the delivery partner, as shown at checkout. The order needs a code at the door, so there is no "leave at the door". */
export const DELIVERY_INSTRUCTIONS = ["Call when you arrive", "Don't ring the bell", "I'll collect it at the gate", "Pet at home"] as const;

export const placeOrderSchema = z.object({
  addressId: id,
  paymentMethod: z.enum(["upi", "card", "netbanking", "cod"]),
  couponCode: z.string().trim().max(30).optional().nullable(),
  prescriptionId: id.optional().nullable(),
  /** Instead of a prescription: a doctor calls this number. */
  consultPhone: phone.optional().nullable(),
  tip: z.coerce.number().min(0).max(200).optional(),
  donate: z.boolean().optional(),
  instructions: z.array(z.enum(DELIVERY_INSTRUCTIONS)).max(4).optional(),
  note: z.string().trim().max(120).optional(),
  /** Surge charge shown to the customer, so a surge that starts later never surprises them. */
  surgeFee: z.number().min(0).max(1000).optional(),
  /** Spin gifts in the total that was shown. */
  giftIds: z.array(id).max(5).optional(),
});

/** A doctor added by an admin. */
export const newDoctorSchema = z.object({
  name: z.string().trim().min(3, "Enter the name").max(120), specializationId: id, qualifications: z.string().trim().min(2, "Enter the qualifications").max(200), registrationNo: z.string().trim().min(3, "Enter the registration number").max(60),
  experienceYears: z.number().int().min(0).max(70), fee: z.number().min(0).max(100000), clinicName: z.string().trim().min(2, "Enter the clinic").max(160), clinicAddress: z.string().trim().min(5, "Enter the clinic address").max(255), cityId: id, phone, languages: z.string().trim().min(2).max(160), email,
});

/** What a doctor does with a call (doctor portal). */
export const doctorCallSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("online"), online: z.boolean() }),
  z.object({ action: z.literal("take"), id }),
  z.object({ action: z.literal("no_answer"), id }),
  z.object({ action: z.literal("decline"), id, reason: z.string().trim().min(3, "Tell the customer why").max(300) }),
  z.object({
    action: z.literal("issue"), id,
    patientName: z.string().trim().min(2, "Enter the patient's name").max(120),
    patientAge: z.coerce.number({ error: "Enter the age" }).int().min(0).max(120),
    patientSex: z.enum(["male", "female", "other"], { error: "Choose the sex" }),
    complaint: z.string().trim().min(3, "Enter the complaint").max(500),
    diagnosis: z.string().trim().min(3, "Enter the diagnosis").max(500),
    advice: z.string().trim().max(1000).optional(),
    medicines: z.array(z.object({ dose: z.string().trim().min(2, "Enter the dose of every medicine").max(160), days: z.coerce.number({ error: "Enter the days" }).int().min(1, "Enter the days").max(180) })).min(1).max(50),
    confirmed: z.literal(true, { error: "Confirm that you have spoken to the patient" }),
  }),
]);

export const rxReviewSchema = z.object({ action: z.enum(["approved", "rejected", "needs_clarity"]), reason: z.string().trim().max(500).optional() });
export const vendorRespondSchema = z.object({ accept: z.boolean(), reason: z.string().trim().max(255).optional() });
export const vendorStatusSchema = z.object({ status: z.enum(["preparing", "ready_for_pickup"]) });
export const partnerRespondSchema = z.object({ accept: z.boolean(), reason: z.string().trim().max(255).optional() });
export const partnerAdvanceSchema = z.object({
  action: z.enum(["going_to_pickup", "arrived_at_pharmacy", "pickup", "arrived_at_customer", "deliver", "fail", "return_to_vendor"]),
  otp: z.string().regex(/^\d{4,6}$/).optional(),
  reason: z.string().trim().max(255).optional(),
  proofNote: z.string().trim().max(255).optional(),
});
export const onlineSchema = z.object({ online: z.boolean(), lat: z.number().optional(), lng: z.number().optional() });

export const inventoryUpdateSchema = z.object({
  productId: id,
  price: z.coerce.number().positive().max(100000),
  stock: z.coerce.number().int().min(0).max(100000),
  batchNo: z.string().trim().max(40).optional(),
  expiry: dateStr.optional(),
});

/** One product as edited in the admin catalogue, with the price and stock of the stores that sell it. */
export const productEditSchema = z.object({
  name: z.string().trim().min(2, "Enter a name").max(180),
  categoryId: id,
  brand: z.string().trim().max(100),
  manufacturer: z.string().trim().max(140),
  composition: z.string().trim().max(160),
  form: z.string().trim().min(2, "Choose a form").max(40),
  strength: z.string().trim().max(60),
  packSize: z.string().trim().min(1, "Enter the pack size").max(60),
  mrp: z.number({ error: "Enter the MRP" }).positive("The MRP must be more than 0").max(100000),
  gstPct: z.number({ error: "Enter the GST" }).min(0).max(28),
  rxRequired: z.boolean(),
  isDemo: z.boolean(),
  description: z.string().trim().max(8000),
  storage: z.string().trim().max(255),
  imageUrl: z.string().max(255),
  stores: z.array(z.object({
    inventoryId: id,
    price: z.number({ error: "Enter a price for every store" }).positive("A price must be more than 0").max(100000),
    /** Left out when it was not touched, so that sales made meanwhile are not undone. */
    stock: z.object({ from: z.number().int(), to: z.number({ error: "Enter the stock" }).int("Stock is a whole number").min(0).max(100000) }).optional(),
  })).max(200),
});

export const vendorRegistrationSchema = z.object({
  businessName: shortText(160),
  ownerName: shortText(120),
  phone,
  email,
  password: z.string().min(8).max(100),
  address: shortText(255),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  gstin: z.string().trim().regex(/^[0-9A-Z]{15}$/, "GSTIN must be 15 characters").optional().or(z.literal("")),
  licenceType: z.enum(["retail", "wholesale"]),
  drugLicenceNo: shortText(80),
  licenceValidTo: dateStr,
  pharmacistName: z.string().trim().max(120).optional(),
  pharmacistRegNo: z.string().trim().max(80).optional(),
  bankAccount: z.string().trim().regex(/^\d{9,18}$/, "Account number should be 9–18 digits"),
  ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Invalid IFSC"),
  openTime: timeStr,
  closeTime: timeStr,
  serviceRadiusKm: z.coerce.number().min(1).max(10),
});

export const partnerRegistrationSchema = z.object({
  name: shortText(120),
  phone,
  email,
  password: z.string().min(8).max(100),
  vehicleType: z.enum(["bicycle", "scooter", "motorcycle", "ev"]),
  vehicleNo: z.string().trim().max(20).optional(),
  drivingLicenceNo: z.string().trim().max(40).optional(),
  upiOrAccount: z.string().trim().min(5).max(60),
  emergencyContact: shortText(120),
  zoneId: id.optional(),
});

export const labBookingSchema = z.object({
  labId: id,
  testId: id,
  patientName: shortText(120),
  patientAge: z.coerce.number().int().min(0).max(120),
  patientGender: z.enum(["male", "female", "other"]),
  mode: z.enum(["home", "visit"]),
  slotDate: dateStr,
  slotTime: timeStr,
  addressId: id.optional().nullable(),
  paymentMethod: z.enum(["upi", "card", "netbanking", "cod"]),
});

export const appointmentSchema = z.object({
  doctorId: id,
  date: dateStr,
  time: timeStr,
  patientName: shortText(120),
  patientPhone: phone,
  reason: z.string().trim().max(255).optional(),
});

export const payoutRuleSchema = z.object({
  name: shortText(120),
  cityId: id.optional().nullable(),
  zoneId: id.optional().nullable(),
  basePay: z.coerce.number().min(0),
  includedKm: z.coerce.number().min(0),
  perKm: z.coerce.number().min(0),
  orderValuePct: z.coerce.number().min(0).max(100),
  orderValueCap: z.coerce.number().min(0).optional().nullable(),
  minPayout: z.coerce.number().min(0),
  maxPayout: z.coerce.number().min(0).optional().nullable(),
  peakMultiplier: z.coerce.number().min(1).max(5),
  peakHours: z.array(z.object({ from: timeStr, to: timeStr })).optional().nullable(),
  weekendBonus: z.coerce.number().min(0),
  weatherBonus: z.coerce.number().min(0),
  waitingFreeMins: z.coerce.number().int().min(0),
  waitingPerMin: z.coerce.number().min(0),
  cancellationComp: z.coerce.number().min(0),
  returnComp: z.coerce.number().min(0),
  distanceSlabs: z.array(z.object({ uptoKm: z.number().positive(), perKm: z.number().min(0) })).optional().nullable(),
  orderValueSlabs: z.array(z.object({ minValue: z.number().min(0), bonus: z.number().min(0) })).optional().nullable(),
  effectiveFrom: z.string().optional(),
});

export const payoutSimSchema = payoutRuleSchema.partial().extend({
  ruleId: id.optional(),
  pickupKm: z.coerce.number().min(0).max(50),
  dropKm: z.coerce.number().min(0).max(50),
  orderValue: z.coerce.number().min(0),
  waitingMins: z.coerce.number().min(0).max(240).optional(),
  at: z.string().optional(),
  badWeather: z.boolean().optional(),
  tip: z.coerce.number().min(0).optional(),
});

/* ---- storefront content (themes, home page, pictures) ---- */
/** A picture on this site: a built-in file or an upload served by /api/v1/media. Empty means "use the default". */
export const imagePath = z.string().regex(/^\/(?!\/)[\w./-]+\.(svg|png|jpe?g|webp)$/i, "Upload a picture").refine((v) => !v.includes(".."), "Invalid picture").or(z.literal(""));
/** A page on this site, e.g. /medicines/category/heart-care?sort=discount */
export const sitePath = z.string().max(200).regex(/^\/(?!\/)[\w/?=&%.,+-]*$/, "Links must start with / and point to a page on this site");
const hex = z.string().regex(/^#[0-9a-f]{6}$/i, "Pick a colour");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");
const slugId = z.string().regex(/^[a-z0-9-]{1,60}$/, "Use lowercase letters, digits and hyphens");
export const toneSchema = z.enum(["green", "teal", "blue", "pink", "amber"]);

export const themeSchema = z
  .object({
    id: slugId.refine((v) => v !== "auto" && v !== "off", "Choose another id"),
    name: shortText(60),
    enabled: z.boolean(),
    startsOn: day,
    endsOn: day,
    colors: z.object({ from: hex, to: hex, card: hex, accent: hex }),
    layout: z.enum(["picture", "tags"]).optional(),
    snow: z.boolean().optional(),
    art: imagePath,
    title: shortText(40),
    subtitle: z.string().max(90),
    cta: z.string().max(24),
    href: sitePath,
    notice: z.object({ enabled: z.boolean(), title: z.string().max(60), text: z.string().max(80) }),
    showCoupons: z.boolean(),
    tiles: z.array(z.object({ title: shortText(30), href: sitePath, image: imagePath, tag: z.string().max(24) })).max(5),
    promo: z.object({ enabled: z.boolean(), title: z.string().max(50), text: z.string().max(90), cta: z.string().max(20), href: sitePath, image: imagePath }),
  })
  .refine((t) => t.startsOn <= t.endsOn, "The end date is before the start date");

export const storefrontSchema = z
  .object({ mode: z.string().max(60), themes: z.array(themeSchema).max(30) })
  .refine((s) => new Set(s.themes.map((t) => t.id)).size === s.themes.length, "Two themes have the same id")
  .refine((s) => s.mode === "auto" || s.mode === "off" || s.themes.some((t) => t.id === s.mode), "Choose a theme from the list");

export const homeSchema = z.object({
  sections: z
    .array(z.object({ id: slugId, type: z.enum(["slider", "services", "categories", "topSelling", "products", "deals", "reorder", "frequent", "trust", "labTests", "packages", "doctors", "articles", "recent", "feed"]), title: z.string().max(60), sub: z.string().max(100), category: z.string().max(100), limit: z.number().int().min(1).max(24), enabled: z.boolean() }))
    .max(40),
  services: z.array(z.object({ label: shortText(20), sub: z.string().max(40), href: sitePath, image: imagePath, tone: toneSchema, enabled: z.boolean() })).max(4),
});

const moment = z.iso.datetime({ message: "Choose a date and time" }).or(z.literal(""));
export const operationsSchema = z.object({
  surge: z.object({ enabled: z.boolean(), fee: z.number().min(0).max(500), avoidAbove: z.number().min(0).max(100000), until: moment, title: z.string().trim().max(80), text: z.string().trim().max(120) }),
  orders: z.object({ paused: z.boolean(), resumeAt: moment, title: z.string().trim().max(80), text: z.string().trim().max(160) }),
}).superRefine((o, ctx) => {
  if (o.surge.enabled && o.surge.fee <= 0) ctx.addIssue({ code: "custom", message: "Enter a surge charge above ₹0" });
  if (o.surge.enabled && o.surge.until && new Date(o.surge.until) <= new Date()) ctx.addIssue({ code: "custom", message: "The surge end time is in the past" });
  if (o.orders.paused && o.orders.resumeAt && new Date(o.orders.resumeAt) <= new Date()) ctx.addIssue({ code: "custom", message: "The reopening time is in the past" });
});

const km = z.number().min(0).max(50);
/** Admin → Delivery rules. Keys that are not here keep their saved value. */
export const deliveryRulesSchema = z.object({
  checkout: z.object({
    deliveryFee: z.object({
      mode: z.enum(["per_km", "slabs"]).default("per_km"),
      base: z.number().min(0).max(500),
      includedKm: km,
      perKm: z.number().min(0).max(100),
      freeAbove: z.number().min(0).max(100000),
      maxFee: z.number().min(0).max(1000),
      slabs: z.array(z.object({ upToKm: z.number().min(0.5).max(50), fee: z.number().min(0).max(500) })).max(8).optional(),
      round: z.boolean().default(false),
    }),
    platformFee: z.number().min(0).max(500),
    smallCart: z.object({ below: z.number().min(0).max(10000), fee: z.number().min(0).max(500) }),
  }),
  service: z.object({ maxRadiusKm: z.number().min(1).max(30), pinReachKm: z.number().min(1).max(40) }),
  assignment: z.object({
    vendorAcceptSeconds: z.number().int().min(30).max(1800),
    maxVendorAttempts: z.number().int().min(1).max(20),
    noVendor: z.enum(["cancel", "admin"]),
    deliveryOfferSeconds: z.number().int().min(15).max(600),
    partnerSearchKm: z.number().min(1).max(50),
    partnerMode: z.enum(["all", "one"]),
    partnersAtOnce: z.number().int().min(1).max(50),
    partnerRounds: z.number().int().min(1).max(20),
    partnerSeenMinutes: z.number().int().min(5).max(720),
    whatsapp: z.boolean(),
  }),
}).superRefine((r, ctx) => {
  const f = r.checkout.deliveryFee;
  if (f.mode === "slabs") {
    if (!f.slabs?.length) ctx.addIssue({ code: "custom", message: "Add at least one distance" });
    else if (new Set(f.slabs.map((s) => s.upToKm)).size !== f.slabs.length) ctx.addIssue({ code: "custom", message: "Two distances are the same" });
  } else if (f.maxFee < f.base) ctx.addIssue({ code: "custom", message: "\"Never more than\" is lower than the base charge" });
});

export const categorySchema = z.object({
  id: id.optional(),
  name: shortText(100),
  slug: slugId,
  color: hex,
  sortOrder: z.number().int().min(0).max(9999),
  parentId: id.nullable(),
  /** Only for a new category; it never moves to another section. */
  sectionId: id.optional(),
  image: imagePath,
});

export const blogPostSchema = z.object({
  title: shortText(200),
  slug: z.string().trim().regex(/^[a-z0-9-]{3,180}$/, "Lowercase letters, digits and hyphens"),
  excerpt: shortText(400),
  body: z.string().min(20).max(100000),
  categoryId: id,
  tags: z.string().max(255).optional(),
  imageUrl: imagePath.optional(),
  authorName: shortText(120),
  seoTitle: z.string().max(200).optional(),
  seoDescription: z.string().max(300).optional(),
  publishAt: z.string().optional().nullable(),
});

export const ticketSchema = z.object({ category: z.enum(["order", "payment", "prescription", "lab", "doctor", "account", "other"]), subject: shortText(160), message: shortText(4000), orderId: id.optional().nullable() });

export type AddressInput = z.infer<typeof addressSchema>;
export type VendorRegistration = z.infer<typeof vendorRegistrationSchema>;
export type PartnerRegistration = z.infer<typeof partnerRegistrationSchema>;
export { z };

const rupees = z.number().min(0).max(100_000);
export const spinSchema = z.object({
  enabled: z.boolean(),
  minOrder: rupees,
  validDays: z.number().int().min(1).max(365),
  monthlyBudget: z.number().min(0).max(10_000_000),
  gifts: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]{1,40}$/),
        kind: z.enum(["coupon", "cart", "free_delivery"]),
        type: z.enum(["percent", "flat"]),
        value: rupees,
        maxDiscount: rupees,
        minOrder: rupees,
        chance: z.number().min(0).max(100),
        monthlyLimit: z.number().int().min(0).max(1_000_000).nullable(),
      })
        .refine((g) => g.kind === "free_delivery" || g.value > 0, "Every discount needs an amount above 0")
        .refine((g) => g.kind === "free_delivery" || g.type === "flat" || (g.value <= 100 && g.maxDiscount > 0), "A percent gift needs a highest discount in ₹, and can be at most 100%")
        .refine((g) => g.kind === "free_delivery" || g.type === "percent" || g.minOrder >= g.value, "A ₹ gift needs a smallest order of at least the same amount"),
    )
    .min(2, "Add at least 2 gifts")
    .max(8),
})
  .refine((s) => new Set(s.gifts.map((g) => g.id)).size === s.gifts.length, "Two gifts have the same id")
  .refine((s) => Math.abs(s.gifts.reduce((n, g) => n + g.chance, 0) - 100) < 0.05, "The chances must add up to 100%");
