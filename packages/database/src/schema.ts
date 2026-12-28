/**
 * MySQL 8 schema for the healthcare marketplace.
 *
 * Conventions
 * - Money: DECIMAL(12,2), read as strings by mysql2 and converted with helpers in @medical/core/money.
 * - Location: DECIMAL(10,7) lat/lng columns with B-tree indexes for bounding-box pre-filtering;
 *   exact distance uses MySQL ST_Distance_Sphere() in queries (see @medical/core/geo).
 * - Sensitive values (bank accounts, UPI) are stored encrypted (AES-256-GCM, see @medical/core/crypto).
 * - Private files (prescriptions, lab reports, KYC) are stored outside the web root; only storage keys live here.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  datetime,
  decimal,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

const id = () => bigint("id", { mode: "number", unsigned: true }).autoincrement().primaryKey();
const ref = (name: string) => bigint(name, { mode: "number", unsigned: true });
const money = (name: string) => decimal(name, { precision: 12, scale: 2 });
const lat = (name = "lat") => decimal(name, { precision: 10, scale: 7 });
const lng = (name = "lng") => decimal(name, { precision: 10, scale: 7 });
const createdAt = () => timestamp("created_at").notNull().defaultNow();
const updatedAt = () => timestamp("updated_at").notNull().defaultNow().onUpdateNow();

export const ROLES = ["customer", "vendor", "delivery", "lab", "doctor", "admin", "support"] as const;
export type Role = (typeof ROLES)[number];

/* ------------------------------------------------------------------ identity */

export const users = mysqlTable(
  "users",
  {
    id: id(),
    role: mysqlEnum("role", ROLES).notNull().default("customer"),
    name: varchar("name", { length: 120 }),
    phone: varchar("phone", { length: 20 }),
    email: varchar("email", { length: 190 }),
    passwordHash: varchar("password_hash", { length: 255 }),
    totpSecret: varchar("totp_secret", { length: 64 }),
    status: mysqlEnum("status", ["active", "suspended", "deletion_requested", "deleted"]).notNull().default("active"),
    marketingConsent: boolean("marketing_consent").notNull().default(false),
    dataConsentAt: datetime("data_consent_at"),
    deletionRequestedAt: datetime("deletion_requested_at"),
    lastLoginAt: datetime("last_login_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_phone_uq").on(t.phone), uniqueIndex("users_email_uq").on(t.email), index("users_role_idx").on(t.role)],
);

export const sessions = mysqlTable(
  "sessions",
  {
    id: varchar("id", { length: 64 }).primaryKey(), // sha256 of the cookie token
    userId: ref("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    userAgent: varchar("user_agent", { length: 255 }),
    ip: varchar("ip", { length: 64 }),
    expiresAt: datetime("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const otpCodes = mysqlTable(
  "otp_codes",
  {
    id: id(),
    target: varchar("target", { length: 190 }).notNull(),
    purpose: varchar("purpose", { length: 30 }).notNull().default("login"),
    codeHash: varchar("code_hash", { length: 64 }).notNull(),
    attempts: int("attempts").notNull().default(0),
    expiresAt: datetime("expires_at").notNull(),
    consumedAt: datetime("consumed_at"),
    createdAt: createdAt(),
  },
  (t) => [index("otp_target_idx").on(t.target, t.purpose)],
);

export const permissions = mysqlTable("permissions", {
  key: varchar("key", { length: 80 }).primaryKey(),
  description: varchar("description", { length: 255 }).notNull(),
});

export const rolePermissions = mysqlTable(
  "role_permissions",
  {
    role: mysqlEnum("role", ROLES).notNull(),
    permission: varchar("permission", { length: 80 })
      .notNull()
      .references(() => permissions.key, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.role, t.permission] })],
);

export const customerProfiles = mysqlTable("customer_profiles", {
  userId: ref("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  gender: varchar("gender", { length: 20 }),
  dob: date("dob"),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ geography */

export const cities = mysqlTable("cities", {
  id: id(),
  name: varchar("name", { length: 80 }).notNull(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  state: varchar("state", { length: 80 }).notNull(),
  lat: lat().notNull(),
  lng: lng().notNull(),
  maxRadiusKm: decimal("max_radius_km", { precision: 5, scale: 2 }),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const zones = mysqlTable(
  "zones",
  {
    id: id(),
    cityId: ref("city_id")
      .notNull()
      .references(() => cities.id),
    name: varchar("name", { length: 80 }).notNull(),
    slug: varchar("slug", { length: 80 }).notNull(),
    centerLat: lat("center_lat").notNull(),
    centerLng: lng("center_lng").notNull(),
    radiusKm: decimal("radius_km", { precision: 5, scale: 2 }).notNull(),
    maxRadiusKm: decimal("max_radius_km", { precision: 5, scale: 2 }),
    /** Optional GeoJSON polygon ([[lng,lat],...]); when present it is used instead of the circle. */
    polygon: json("polygon").$type<[number, number][] | null>(),
    active: boolean("active").notNull().default(true),
  },
  (t) => [uniqueIndex("zones_city_slug_uq").on(t.cityId, t.slug)],
);

/** PIN codes we deliver to. Delivery is allowed only when the address/location PIN code is active here. */
export const servicePincodes = mysqlTable(
  "service_pincodes",
  {
    id: id(),
    pincode: varchar("pincode", { length: 6 }).notNull(),
    cityId: ref("city_id")
      .notNull()
      .references(() => cities.id),
    zoneId: ref("zone_id").references(() => zones.id),
    areaName: varchar("area_name", { length: 120 }).notNull(),
    lat: lat().notNull(),
    lng: lng().notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("service_pincodes_pincode_uq").on(t.pincode)],
);

export const addresses = mysqlTable(
  "addresses",
  {
    id: id(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    label: varchar("label", { length: 40 }).notNull().default("Home"),
    recipientName: varchar("recipient_name", { length: 120 }).notNull(),
    phone: varchar("phone", { length: 20 }).notNull(),
    line1: varchar("line1", { length: 255 }).notNull(),
    line2: varchar("line2", { length: 255 }),
    landmark: varchar("landmark", { length: 120 }),
    city: varchar("city", { length: 80 }).notNull(),
    pincode: varchar("pincode", { length: 10 }).notNull(),
    lat: lat().notNull(),
    lng: lng().notNull(),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("addresses_user_idx").on(t.userId)],
);

/* ------------------------------------------------------------------ vendors */

/** The parts of the shop. Items, categories and stores each belong to one; new ones are medicine unless told otherwise. */
export const SECTION = { medicine: 1, grocery: 2 } as const;
/** The section whose items and stores customers get, on the site and from every customer API. */
export const SHOP_SECTION: number = SECTION.medicine;

export const sections = mysqlTable("sections", {
  id: id(),
  slug: varchar("slug", { length: 40 }).notNull().unique(),
  name: varchar("name", { length: 80 }).notNull(),
  sortOrder: int("sort_order").notNull().default(0),
  /** Off: prepared, but not open for customers yet. */
  active: boolean("active").notNull().default(false),
  createdAt: createdAt(),
});

export const vendors = mysqlTable(
  "vendors",
  {
    id: id(),
    sectionId: ref("section_id")
      .notNull()
      .default(SECTION.medicine)
      .references(() => sections.id),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    businessName: varchar("business_name", { length: 160 }).notNull(),
    ownerName: varchar("owner_name", { length: 120 }).notNull(),
    phone: varchar("phone", { length: 20 }).notNull(),
    email: varchar("email", { length: 190 }).notNull(),
    address: varchar("address", { length: 255 }).notNull(),
    lat: lat().notNull(),
    lng: lng().notNull(),
    cityId: ref("city_id")
      .notNull()
      .references(() => cities.id),
    zoneId: ref("zone_id").references(() => zones.id),
    gstin: varchar("gstin", { length: 20 }),
    bankAccountEnc: text("bank_account_enc"),
    openTime: varchar("open_time", { length: 5 }).notNull().default("08:00"),
    closeTime: varchar("close_time", { length: 5 }).notNull().default("22:00"),
    open24x7: boolean("open_24x7").notNull().default(false),
    serviceRadiusKm: decimal("service_radius_km", { precision: 5, scale: 2 }).notNull().default("6.00"),
    kycStatus: mysqlEnum("kyc_status", ["pending", "approved", "rejected", "suspended"]).notNull().default("pending"),
    kycNote: varchar("kyc_note", { length: 255 }),
    acceptingOrders: boolean("accepting_orders").notNull().default(true),
    rating: decimal("rating", { precision: 3, scale: 2 }).notNull().default("4.50"),
    acceptanceRate: decimal("acceptance_rate", { precision: 5, scale: 2 }).notNull().default("95.00"),
    avgPrepMins: int("avg_prep_mins").notNull().default(10),
    commissionPct: decimal("commission_pct", { precision: 5, scale: 2 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("vendors_geo_idx").on(t.lat, t.lng), index("vendors_city_idx").on(t.cityId, t.kycStatus), uniqueIndex("vendors_user_uq").on(t.userId)],
);

/** Each licence held by a vendor. Only RETAIL licences make a vendor eligible for consumer orders. */
export const vendorLicences = mysqlTable(
  "vendor_licences",
  {
    id: id(),
    vendorId: ref("vendor_id")
      .notNull()
      .references(() => vendors.id, { onDelete: "cascade" }),
    type: mysqlEnum("type", ["retail", "wholesale"]).notNull(),
    licenceNo: varchar("licence_no", { length: 80 }).notNull(),
    pharmacistName: varchar("pharmacist_name", { length: 120 }),
    pharmacistRegNo: varchar("pharmacist_reg_no", { length: 80 }),
    validTo: date("valid_to").notNull(),
    verified: boolean("verified").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("vendor_licences_vendor_idx").on(t.vendorId)],
);

export const vendorDocuments = mysqlTable("vendor_documents", {
  id: id(),
  vendorId: ref("vendor_id")
    .notNull()
    .references(() => vendors.id, { onDelete: "cascade" }),
  type: varchar("type", { length: 40 }).notNull(),
  storageKey: varchar("storage_key", { length: 255 }).notNull(),
  status: mysqlEnum("status", ["pending", "approved", "rejected"]).notNull().default("pending"),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ catalogue */

export const categories = mysqlTable("categories", {
  id: id(),
  sectionId: ref("section_id")
    .notNull()
    .default(SECTION.medicine)
    .references(() => sections.id),
  parentId: ref("parent_id"),
  name: varchar("name", { length: 100 }).notNull(),
  slug: varchar("slug", { length: 100 }).notNull().unique(),
  icon: varchar("icon", { length: 40 }).notNull().default("pill"),
  color: varchar("color", { length: 20 }).notNull().default("#e8f5ee"),
  sortOrder: int("sort_order").notNull().default(0),
  commissionPct: decimal("commission_pct", { precision: 5, scale: 2 }),
});

export const brands = mysqlTable("brands", {
  id: id(),
  name: varchar("name", { length: 100 }).notNull(),
  slug: varchar("slug", { length: 100 }).notNull().unique(),
});

export const manufacturers = mysqlTable("manufacturers", {
  id: id(),
  name: varchar("name", { length: 140 }).notNull().unique(),
});

export const compositions = mysqlTable("compositions", {
  id: id(),
  name: varchar("name", { length: 160 }).notNull().unique(),
});

export const products = mysqlTable(
  "products",
  {
    id: id(),
    sectionId: ref("section_id")
      .notNull()
      .default(SECTION.medicine)
      .references(() => sections.id),
    slug: varchar("slug", { length: 160 }).notNull().unique(),
    name: varchar("name", { length: 180 }).notNull(),
    categoryId: ref("category_id")
      .notNull()
      .references(() => categories.id),
    brandId: ref("brand_id").references(() => brands.id),
    manufacturerId: ref("manufacturer_id").references(() => manufacturers.id),
    compositionId: ref("composition_id").references(() => compositions.id),
    strength: varchar("strength", { length: 60 }),
    form: varchar("form", { length: 40 }).notNull().default("Tablet"),
    packSize: varchar("pack_size", { length: 60 }).notNull(),
    mrp: money("mrp").notNull(),
    gstPct: decimal("gst_pct", { precision: 5, scale: 2 }).notNull().default("12.00"),
    rxRequired: boolean("rx_required").notNull().default(false),
    /** Restricted products are never sold online unless an admin explicitly lifts the restriction after legal review. */
    restricted: boolean("restricted").notNull().default(false),
    schedule: varchar("schedule", { length: 20 }),
    description: text("description"),
    storage: varchar("storage", { length: 255 }),
    imageUrl: varchar("image_url", { length: 255 }),
    verified: boolean("verified").notNull().default(false),
    reviewedBy: varchar("reviewed_by", { length: 120 }),
    reviewedAt: datetime("reviewed_at"),
    isDemo: boolean("is_demo").notNull().default(true),
    active: boolean("active").notNull().default(true),
    popularity: int("popularity").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    index("products_category_idx").on(t.categoryId),
    index("products_name_idx").on(t.name),
    index("products_active_restricted_pop_idx").on(t.active, t.restricted, t.popularity, t.id),
    index("products_active_restricted_mrp_idx").on(t.active, t.restricted, t.mrp),
    index("products_cat_active_idx").on(t.categoryId, t.active, t.restricted),
  ],
);

/** Many-to-many product-to-category mapping (diseases, concerns, subcategories). */
export const productCategories = mysqlTable(
  "product_categories",
  {
    productId: ref("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    categoryId: ref("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.categoryId] }),
    index("pc_category_idx").on(t.categoryId),
    index("pc_cat_prod_idx").on(t.categoryId, t.productId),
  ],
);

export const vendorInventory = mysqlTable(
  "vendor_inventory",
  {
    id: id(),
    vendorId: ref("vendor_id")
      .notNull()
      .references(() => vendors.id, { onDelete: "cascade" }),
    productId: ref("product_id")
      .notNull()
      .references(() => products.id),
    price: money("price").notNull(),
    stock: int("stock").notNull().default(0),
    reserved: int("reserved").notNull().default(0),
    lowStockAt: int("low_stock_at").notNull().default(5),
    active: boolean("active").notNull().default(true),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("inv_vendor_product_uq").on(t.vendorId, t.productId),
    index("inv_product_idx").on(t.productId),
    index("inv_product_active_price_idx").on(t.productId, t.active, t.price),
  ],
);

export const inventoryBatches = mysqlTable(
  "inventory_batches",
  {
    id: id(),
    inventoryId: ref("inventory_id")
      .notNull()
      .references(() => vendorInventory.id, { onDelete: "cascade" }),
    batchNo: varchar("batch_no", { length: 40 }).notNull(),
    expiry: date("expiry", { mode: "string" }).notNull(),
    qty: int("qty").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("batches_inv_idx").on(t.inventoryId), index("batches_expiry_idx").on(t.expiry)],
);

export const inventoryAdjustments = mysqlTable("inventory_adjustments", {
  id: id(),
  inventoryId: ref("inventory_id")
    .notNull()
    .references(() => vendorInventory.id, { onDelete: "cascade" }),
  delta: int("delta").notNull(),
  reason: varchar("reason", { length: 120 }).notNull(),
  actorId: ref("actor_id"),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ prescriptions */

export const prescriptions = mysqlTable(
  "prescriptions",
  {
    id: id(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    storageKey: varchar("storage_key", { length: 255 }).notNull(),
    mime: varchar("mime", { length: 60 }).notNull(),
    patientName: varchar("patient_name", { length: 120 }),
    doctorName: varchar("doctor_name", { length: 120 }),
    customerNote: varchar("customer_note", { length: 500 }),
    wantsAssistance: boolean("wants_assistance").notNull().default(false),
    status: mysqlEnum("status", ["pending", "approved", "rejected", "needs_clarity"]).notNull().default("pending"),
    reviewerId: ref("reviewer_id"),
    reviewReason: varchar("review_reason", { length: 500 }),
    reviewedAt: datetime("reviewed_at"),
    validTill: date("valid_till"),
    createdAt: createdAt(),
  },
  (t) => [index("rx_user_idx").on(t.userId), index("rx_status_idx").on(t.status)],
);

export const prescriptionReviews = mysqlTable("prescription_reviews", {
  id: id(),
  prescriptionId: ref("prescription_id")
    .notNull()
    .references(() => prescriptions.id, { onDelete: "cascade" }),
  reviewerId: ref("reviewer_id").notNull(),
  action: mysqlEnum("action", ["approved", "rejected", "needs_clarity", "viewed"]).notNull(),
  reason: varchar("reason", { length: 500 }),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ cart */

export const carts = mysqlTable(
  "carts",
  {
    id: id(),
    userId: ref("user_id").references(() => users.id, { onDelete: "cascade" }),
    guestToken: varchar("guest_token", { length: 64 }),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("carts_user_uq").on(t.userId), uniqueIndex("carts_guest_uq").on(t.guestToken)],
);

export const cartItems = mysqlTable(
  "cart_items",
  {
    cartId: ref("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    productId: ref("product_id")
      .notNull()
      .references(() => products.id),
    qty: int("qty").notNull(),
  },
  (t) => [primaryKey({ columns: [t.cartId, t.productId] })],
);

export const wishlist = mysqlTable(
  "wishlist",
  {
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: ref("product_id")
      .notNull()
      .references(() => products.id),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.productId] })],
);

export const coupons = mysqlTable("coupons", {
  id: id(),
  code: varchar("code", { length: 30 }).notNull().unique(),
  description: varchar("description", { length: 160 }).notNull(),
  type: mysqlEnum("type", ["percent", "flat"]).notNull(),
  value: money("value").notNull(),
  maxDiscount: money("max_discount"),
  minOrder: money("min_order").notNull().default("0.00"),
  usageLimit: int("usage_limit"),
  used: int("used").notNull().default(0),
  validTo: datetime("valid_to"),
  sponsoredBy: mysqlEnum("sponsored_by", ["platform", "vendor"]).notNull().default("platform"),
  active: boolean("active").notNull().default(true),
});

/* ------------------------------------------------------------------ orders */

export const ORDER_STATUSES = [
  "pending_payment",
  "rx_review",
  "awaiting_vendor",
  "vendor_accepted",
  "preparing",
  "ready_for_pickup",
  "searching_partner",
  "partner_assigned",
  "going_to_pickup",
  "arrived_at_pharmacy",
  "picked_up",
  "out_for_delivery",
  "arrived_at_customer",
  "delivered",
  "delivery_failed",
  "returned_to_vendor",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const orders = mysqlTable(
  "orders",
  {
    id: id(),
    code: varchar("code", { length: 20 }).notNull().unique(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    addressId: ref("address_id").references(() => addresses.id),
    addressSnapshot: json("address_snapshot").$type<Record<string, unknown>>().notNull(),
    deliveryLat: lat("delivery_lat").notNull(),
    deliveryLng: lng("delivery_lng").notNull(),
    cityId: ref("city_id").references(() => cities.id),
    zoneId: ref("zone_id").references(() => zones.id),
    vendorId: ref("vendor_id").references(() => vendors.id),
    prescriptionId: ref("prescription_id").references(() => prescriptions.id),
    rxRequired: boolean("rx_required").notNull().default(false),
    status: mysqlEnum("status", ORDER_STATUSES).notNull().default("pending_payment"),
    itemsTotal: money("items_total").notNull(),
    mrpTotal: money("mrp_total").notNull(),
    discount: money("discount").notNull().default("0.00"),
    couponCode: varchar("coupon_code", { length: 30 }),
    deliveryFee: money("delivery_fee").notNull().default("0.00"),
    platformFee: money("platform_fee").notNull().default("0.00"),
    smallCartFee: money("small_cart_fee").notNull().default("0.00"),
    taxIncluded: money("tax_included").notNull().default("0.00"),
    tip: money("tip").notNull().default("0.00"),
    /** Optional customer donation (pass-through to the configured cause, never platform revenue). */
    donation: money("donation").notNull().default("0.00"),
    total: money("total").notNull(),
    commission: money("commission").notNull().default("0.00"),
    paymentMethod: mysqlEnum("payment_method", ["upi", "card", "netbanking", "cod"]).notNull(),
    paymentStatus: mysqlEnum("payment_status", ["pending", "paid", "failed", "refunded", "partially_refunded", "cod_pending", "cod_collected"])
      .notNull()
      .default("pending"),
    pickupOtp: varchar("pickup_otp", { length: 6 }).notNull(),
    deliveryOtp: varchar("delivery_otp", { length: 6 }).notNull(),
    straightKm: decimal("straight_km", { precision: 6, scale: 2 }),
    roadKm: decimal("road_km", { precision: 6, scale: 2 }),
    etaMins: int("eta_mins"),
    cancelReason: varchar("cancel_reason", { length: 255 }),
    deliveredAt: datetime("delivered_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("orders_user_idx").on(t.userId, t.createdAt), index("orders_vendor_idx").on(t.vendorId, t.status), index("orders_status_idx").on(t.status)],
);

export const orderItems = mysqlTable(
  "order_items",
  {
    id: id(),
    orderId: ref("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: ref("product_id")
      .notNull()
      .references(() => products.id),
    name: varchar("name", { length: 180 }).notNull(),
    packSize: varchar("pack_size", { length: 60 }).notNull(),
    qty: int("qty").notNull(),
    unitPrice: money("unit_price").notNull(),
    mrp: money("mrp").notNull(),
    gstPct: decimal("gst_pct", { precision: 5, scale: 2 }).notNull(),
    rxRequired: boolean("rx_required").notNull().default(false),
    batchNo: varchar("batch_no", { length: 40 }),
    expiry: date("expiry", { mode: "string" }),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

export const orderStatusHistory = mysqlTable(
  "order_status_history",
  {
    id: id(),
    orderId: ref("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    status: mysqlEnum("status", ORDER_STATUSES).notNull(),
    note: varchar("note", { length: 255 }),
    actorId: ref("actor_id"),
    createdAt: createdAt(),
  },
  (t) => [index("osh_order_idx").on(t.orderId)],
);

export const vendorAssignments = mysqlTable(
  "vendor_assignments",
  {
    id: id(),
    orderId: ref("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    vendorId: ref("vendor_id")
      .notNull()
      .references(() => vendors.id),
    status: mysqlEnum("status", ["offered", "accepted", "rejected", "expired", "cancelled"]).notNull().default("offered"),
    rank: int("rank").notNull(),
    score: decimal("score", { precision: 8, scale: 3 }),
    distanceKm: decimal("distance_km", { precision: 6, scale: 2 }),
    reason: varchar("reason", { length: 255 }),
    offeredAt: datetime("offered_at").notNull(),
    expiresAt: datetime("expires_at").notNull(),
    respondedAt: datetime("responded_at"),
  },
  (t) => [index("va_order_idx").on(t.orderId), index("va_vendor_idx").on(t.vendorId, t.status), index("va_expiry_idx").on(t.status, t.expiresAt)],
);

/* ------------------------------------------------------------------ delivery */

export const deliveryPartners = mysqlTable(
  "delivery_partners",
  {
    id: id(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    name: varchar("name", { length: 120 }).notNull(),
    phone: varchar("phone", { length: 20 }).notNull(),
    email: varchar("email", { length: 190 }),
    photoUrl: varchar("photo_url", { length: 255 }),
    vehicleType: mysqlEnum("vehicle_type", ["bicycle", "scooter", "motorcycle", "ev"]).notNull().default("motorcycle"),
    vehicleNo: varchar("vehicle_no", { length: 20 }),
    drivingLicenceNo: varchar("driving_licence_no", { length: 40 }),
    payoutEnc: text("payout_enc"),
    emergencyContact: varchar("emergency_contact", { length: 120 }),
    cityId: ref("city_id")
      .notNull()
      .references(() => cities.id),
    zoneId: ref("zone_id").references(() => zones.id),
    kycStatus: mysqlEnum("kyc_status", ["pending", "approved", "rejected", "suspended"]).notNull().default("pending"),
    online: boolean("online").notNull().default(false),
    lastLat: lat("last_lat"),
    lastLng: lng("last_lng"),
    lastSeenAt: datetime("last_seen_at"),
    rating: decimal("rating", { precision: 3, scale: 2 }).notNull().default("4.70"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("dp_user_uq").on(t.userId), index("dp_online_idx").on(t.online, t.kycStatus), index("dp_geo_idx").on(t.lastLat, t.lastLng)],
);

export const deliveryPartnerDocuments = mysqlTable("delivery_partner_documents", {
  id: id(),
  partnerId: ref("partner_id")
    .notNull()
    .references(() => deliveryPartners.id, { onDelete: "cascade" }),
  type: varchar("type", { length: 40 }).notNull(),
  storageKey: varchar("storage_key", { length: 255 }).notNull(),
  status: mysqlEnum("status", ["pending", "approved", "rejected"]).notNull().default("pending"),
  createdAt: createdAt(),
});

/** Location pings. Only recorded while a partner is online (and mostly during active deliveries). */
export const deliveryPartnerLocations = mysqlTable(
  "delivery_partner_locations",
  {
    id: id(),
    partnerId: ref("partner_id")
      .notNull()
      .references(() => deliveryPartners.id, { onDelete: "cascade" }),
    orderId: ref("order_id"),
    lat: lat().notNull(),
    lng: lng().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("dpl_partner_idx").on(t.partnerId, t.createdAt), index("dpl_order_idx").on(t.orderId)],
);

export const deliveryAssignments = mysqlTable(
  "delivery_assignments",
  {
    id: id(),
    orderId: ref("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    partnerId: ref("partner_id")
      .notNull()
      .references(() => deliveryPartners.id),
    status: mysqlEnum("status", ["offered", "accepted", "rejected", "expired", "completed", "failed", "cancelled"]).notNull().default("offered"),
    pickupKm: decimal("pickup_km", { precision: 6, scale: 2 }).notNull(),
    dropKm: decimal("drop_km", { precision: 6, scale: 2 }).notNull(),
    earningsEstimate: money("earnings_estimate").notNull(),
    payoutRuleId: ref("payout_rule_id"),
    ruleSnapshot: json("rule_snapshot").$type<Record<string, unknown>>().notNull(),
    proofNote: varchar("proof_note", { length: 255 }),
    failureReason: varchar("failure_reason", { length: 255 }),
    offeredAt: datetime("offered_at").notNull(),
    expiresAt: datetime("expires_at").notNull(),
    respondedAt: datetime("responded_at"),
    arrivedPickupAt: datetime("arrived_pickup_at"),
    pickedUpAt: datetime("picked_up_at"),
    completedAt: datetime("completed_at"),
  },
  (t) => [index("da_order_idx").on(t.orderId), index("da_partner_idx").on(t.partnerId, t.status), index("da_expiry_idx").on(t.status, t.expiresAt)],
);

export const payoutRules = mysqlTable(
  "payout_rules",
  {
    id: id(),
    name: varchar("name", { length: 120 }).notNull(),
    cityId: ref("city_id").references(() => cities.id),
    zoneId: ref("zone_id").references(() => zones.id),
    version: int("version").notNull().default(1),
    basePay: money("base_pay").notNull(),
    includedKm: decimal("included_km", { precision: 5, scale: 2 }).notNull(),
    perKm: money("per_km").notNull(),
    /** Optional distance slabs [{uptoKm, perKm}] that override perKm when present. */
    distanceSlabs: json("distance_slabs").$type<{ uptoKm: number; perKm: number }[] | null>(),
    orderValuePct: decimal("order_value_pct", { precision: 5, scale: 2 }).notNull().default("0.00"),
    orderValueCap: money("order_value_cap"),
    /** Optional order-value slabs [{minValue, bonus}] added on top. */
    orderValueSlabs: json("order_value_slabs").$type<{ minValue: number; bonus: number }[] | null>(),
    minPayout: money("min_payout").notNull(),
    maxPayout: money("max_payout"),
    peakMultiplier: decimal("peak_multiplier", { precision: 4, scale: 2 }).notNull().default("1.00"),
    peakHours: json("peak_hours").$type<{ from: string; to: string }[] | null>(),
    weekendBonus: money("weekend_bonus").notNull().default("0.00"),
    weatherBonus: money("weather_bonus").notNull().default("0.00"),
    waitingFreeMins: int("waiting_free_mins").notNull().default(10),
    waitingPerMin: money("waiting_per_min").notNull().default("0.00"),
    cancellationComp: money("cancellation_comp").notNull().default("0.00"),
    returnComp: money("return_comp").notNull().default("0.00"),
    effectiveFrom: datetime("effective_from").notNull(),
    effectiveTo: datetime("effective_to"),
    active: boolean("active").notNull().default(true),
    createdBy: ref("created_by"),
    createdAt: createdAt(),
  },
  (t) => [index("pr_scope_idx").on(t.cityId, t.zoneId, t.active)],
);

export const deliveryEarnings = mysqlTable(
  "delivery_earnings",
  {
    id: id(),
    assignmentId: ref("assignment_id")
      .notNull()
      .references(() => deliveryAssignments.id),
    partnerId: ref("partner_id")
      .notNull()
      .references(() => deliveryPartners.id),
    orderId: ref("order_id")
      .notNull()
      .references(() => orders.id),
    kind: mysqlEnum("kind", ["delivery", "cancellation", "return"]).notNull().default("delivery"),
    breakdown: json("breakdown").$type<Record<string, unknown>>().notNull(),
    amount: money("amount").notNull(),
    tip: money("tip").notNull().default("0.00"),
    status: mysqlEnum("status", ["pending", "in_payout", "paid"]).notNull().default("pending"),
    settlementId: ref("settlement_id"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("de_assignment_kind_uq").on(t.assignmentId, t.kind), index("de_partner_idx").on(t.partnerId, t.createdAt)],
);

/* ------------------------------------------------------------------ money */

export const payments = mysqlTable(
  "payments",
  {
    id: id(),
    refType: mysqlEnum("ref_type", ["order", "lab_booking", "appointment"]).notNull(),
    refId: ref("ref_id").notNull(),
    userId: ref("user_id").notNull(),
    amount: money("amount").notNull(),
    method: mysqlEnum("method", ["upi", "card", "netbanking", "cod"]).notNull(),
    provider: varchar("provider", { length: 30 }).notNull(),
    providerOrderId: varchar("provider_order_id", { length: 80 }),
    providerPaymentId: varchar("provider_payment_id", { length: 80 }),
    status: mysqlEnum("status", ["created", "paid", "failed", "refunded", "partially_refunded"]).notNull().default("created"),
    idempotencyKey: varchar("idempotency_key", { length: 80 }).notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("payments_ref_idx").on(t.refType, t.refId), uniqueIndex("payments_provider_order_uq").on(t.providerOrderId)],
);

export const paymentWebhookEvents = mysqlTable("payment_webhook_events", {
  id: varchar("id", { length: 80 }).primaryKey(), // provider event id — makes webhook processing idempotent
  provider: varchar("provider", { length: 30 }).notNull(),
  type: varchar("type", { length: 60 }).notNull(),
  payload: json("payload").notNull(),
  processedAt: datetime("processed_at"),
  createdAt: createdAt(),
});

export const refunds = mysqlTable("refunds", {
  id: id(),
  paymentId: ref("payment_id")
    .notNull()
    .references(() => payments.id),
  amount: money("amount").notNull(),
  reason: varchar("reason", { length: 255 }).notNull(),
  status: mysqlEnum("status", ["requested", "processed", "failed"]).notNull().default("requested"),
  idempotencyKey: varchar("idempotency_key", { length: 80 }).notNull().unique(),
  actorId: ref("actor_id"),
  createdAt: createdAt(),
  processedAt: datetime("processed_at"),
});

export const LEDGER_ACCOUNTS = [
  "customer_payments",
  "cod_receivable",
  "vendor_payable",
  "platform_commission",
  "platform_fee_revenue",
  "delivery_fee_revenue",
  "delivery_partner_payable",
  "delivery_expense",
  "lab_payable",
  "doctor_payable",
  "tax_payable",
  "discount_expense",
  "donations_payable",
  "refunds",
  "settlements_paid",
  "adjustments",
] as const;

/** Double-entry ledger: every transaction (txn_id) has balanced debit and credit lines. */
export const ledgerEntries = mysqlTable(
  "ledger_entries",
  {
    id: id(),
    txnId: varchar("txn_id", { length: 80 }).notNull(),
    account: mysqlEnum("account", LEDGER_ACCOUNTS).notNull(),
    partyType: varchar("party_type", { length: 20 }),
    partyId: ref("party_id"),
    refType: varchar("ref_type", { length: 30 }).notNull(),
    refId: ref("ref_id").notNull(),
    debit: money("debit").notNull().default("0.00"),
    credit: money("credit").notNull().default("0.00"),
    memo: varchar("memo", { length: 255 }),
    createdAt: createdAt(),
  },
  (t) => [index("ledger_txn_idx").on(t.txnId), index("ledger_account_idx").on(t.account, t.createdAt), index("ledger_party_idx").on(t.partyType, t.partyId)],
);

/** One row per posted ledger transaction; the unique key makes postings idempotent. */
export const ledgerTransactions = mysqlTable("ledger_transactions", {
  txnId: varchar("txn_id", { length: 80 }).primaryKey(),
  kind: varchar("kind", { length: 40 }).notNull(),
  createdAt: createdAt(),
});

export const settlements = mysqlTable(
  "settlements",
  {
    id: id(),
    partyType: mysqlEnum("party_type", ["vendor", "delivery", "lab", "doctor"]).notNull(),
    partyId: ref("party_id").notNull(),
    amount: money("amount").notNull(),
    periodStart: datetime("period_start").notNull(),
    periodEnd: datetime("period_end").notNull(),
    status: mysqlEnum("status", ["pending", "processing", "paid", "failed"]).notNull().default("pending"),
    reference: varchar("reference", { length: 80 }),
    idempotencyKey: varchar("idempotency_key", { length: 80 }).notNull().unique(),
    createdAt: createdAt(),
    paidAt: datetime("paid_at"),
  },
  (t) => [index("settlements_party_idx").on(t.partyType, t.partyId)],
);

export const commissionRules = mysqlTable("commission_rules", {
  id: id(),
  scope: mysqlEnum("scope", ["global", "category", "vendor", "lab_booking", "appointment"]).notNull(),
  scopeId: ref("scope_id"),
  pct: decimal("pct", { precision: 5, scale: 2 }).notNull().default("0.00"),
  fixed: money("fixed").notNull().default("0.00"),
  active: boolean("active").notNull().default(true),
});

/* ------------------------------------------------------------------ labs */

export const laboratories = mysqlTable(
  "laboratories",
  {
    id: id(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    name: varchar("name", { length: 160 }).notNull(),
    slug: varchar("slug", { length: 160 }).notNull().unique(),
    accreditation: varchar("accreditation", { length: 120 }),
    licenceNo: varchar("licence_no", { length: 80 }).notNull(),
    address: varchar("address", { length: 255 }).notNull(),
    lat: lat().notNull(),
    lng: lng().notNull(),
    cityId: ref("city_id")
      .notNull()
      .references(() => cities.id),
    homeCollection: boolean("home_collection").notNull().default(true),
    serviceRadiusKm: decimal("service_radius_km", { precision: 5, scale: 2 }).notNull().default("8.00"),
    openTime: varchar("open_time", { length: 5 }).notNull().default("07:00"),
    closeTime: varchar("close_time", { length: 5 }).notNull().default("19:00"),
    slotMinutes: int("slot_minutes").notNull().default(60),
    slotCapacity: int("slot_capacity").notNull().default(3),
    kycStatus: mysqlEnum("kyc_status", ["pending", "approved", "rejected", "suspended"]).notNull().default("pending"),
    rating: decimal("rating", { precision: 3, scale: 2 }).notNull().default("4.50"),
    createdAt: createdAt(),
  },
  (t) => [index("labs_geo_idx").on(t.lat, t.lng)],
);

export const labTests = mysqlTable("lab_tests", {
  id: id(),
  slug: varchar("slug", { length: 160 }).notNull().unique(),
  name: varchar("name", { length: 180 }).notNull(),
  category: varchar("category", { length: 60 }).notNull(),
  isPackage: boolean("is_package").notNull().default(false),
  includes: json("includes").$type<string[] | null>(),
  parameters: int("parameters").notNull().default(1),
  sampleType: varchar("sample_type", { length: 60 }).notNull(),
  preparation: varchar("preparation", { length: 255 }),
  reportHours: int("report_hours").notNull().default(24),
  description: text("description"),
  mrp: money("mrp").notNull(),
  popular: boolean("popular").notNull().default(false),
  isDemo: boolean("is_demo").notNull().default(true),
});

export const labTestPrices = mysqlTable(
  "lab_test_prices",
  {
    labId: ref("lab_id")
      .notNull()
      .references(() => laboratories.id, { onDelete: "cascade" }),
    testId: ref("test_id")
      .notNull()
      .references(() => labTests.id, { onDelete: "cascade" }),
    price: money("price").notNull(),
    active: boolean("active").notNull().default(true),
  },
  (t) => [primaryKey({ columns: [t.labId, t.testId] })],
);

export const labBookings = mysqlTable(
  "lab_bookings",
  {
    id: id(),
    code: varchar("code", { length: 20 }).notNull().unique(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    labId: ref("lab_id")
      .notNull()
      .references(() => laboratories.id),
    testId: ref("test_id")
      .notNull()
      .references(() => labTests.id),
    patientName: varchar("patient_name", { length: 120 }).notNull(),
    patientAge: int("patient_age").notNull(),
    patientGender: varchar("patient_gender", { length: 20 }).notNull(),
    mode: mysqlEnum("mode", ["home", "visit"]).notNull(),
    slotDate: date("slot_date", { mode: "string" }).notNull(),
    slotTime: varchar("slot_time", { length: 5 }).notNull(),
    addressSnapshot: json("address_snapshot").$type<Record<string, unknown> | null>(),
    amount: money("amount").notNull(),
    paymentMethod: mysqlEnum("payment_method", ["upi", "card", "netbanking", "cod"]).notNull(),
    paymentStatus: mysqlEnum("payment_status", ["pending", "paid", "failed", "refunded", "cod_pending", "cod_collected"]).notNull().default("pending"),
    status: mysqlEnum("status", ["booked", "confirmed", "phlebotomist_assigned", "sample_collected", "processing", "report_ready", "cancelled"])
      .notNull()
      .default("booked"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("lb_user_idx").on(t.userId), index("lb_lab_slot_idx").on(t.labId, t.slotDate, t.slotTime)],
);

export const sampleCollections = mysqlTable("sample_collections", {
  id: id(),
  bookingId: ref("booking_id")
    .notNull()
    .references(() => labBookings.id, { onDelete: "cascade" })
    .unique(),
  phlebotomistName: varchar("phlebotomist_name", { length: 120 }).notNull(),
  phlebotomistPhone: varchar("phlebotomist_phone", { length: 20 }),
  status: mysqlEnum("status", ["assigned", "on_the_way", "collected", "handed_to_lab"]).notNull().default("assigned"),
  collectedAt: datetime("collected_at"),
  createdAt: createdAt(),
});

export const labReports = mysqlTable("lab_reports", {
  id: id(),
  bookingId: ref("booking_id")
    .notNull()
    .references(() => labBookings.id, { onDelete: "cascade" }),
  storageKey: varchar("storage_key", { length: 255 }).notNull(),
  mime: varchar("mime", { length: 60 }).notNull(),
  uploadedBy: ref("uploaded_by").notNull(),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ doctors */

export const specializations = mysqlTable("specializations", {
  id: id(),
  name: varchar("name", { length: 100 }).notNull(),
  slug: varchar("slug", { length: 100 }).notNull().unique(),
});

export const doctors = mysqlTable(
  "doctors",
  {
    id: id(),
    userId: ref("user_id").references(() => users.id),
    slug: varchar("slug", { length: 160 }).notNull().unique(),
    name: varchar("name", { length: 120 }).notNull(),
    specializationId: ref("specialization_id")
      .notNull()
      .references(() => specializations.id),
    qualifications: varchar("qualifications", { length: 200 }).notNull(),
    registrationNo: varchar("registration_no", { length: 60 }).notNull(),
    experienceYears: int("experience_years").notNull(),
    clinicName: varchar("clinic_name", { length: 160 }).notNull(),
    clinicAddress: varchar("clinic_address", { length: 255 }).notNull(),
    clinicPhone: varchar("clinic_phone", { length: 20 }),
    lat: lat().notNull(),
    lng: lng().notNull(),
    cityId: ref("city_id")
      .notNull()
      .references(() => cities.id),
    fee: money("fee").notNull(),
    languages: varchar("languages", { length: 160 }).notNull(),
    about: text("about"),
    photoUrl: varchar("photo_url", { length: 255 }),
    /** Weekly schedule: { "1": ["10:00","10:30",...], ... } with 0 = Sunday. */
    schedule: json("schedule").$type<Record<string, string[]>>().notNull(),
    verificationStatus: mysqlEnum("verification_status", ["pending", "verified", "rejected"]).notNull().default("pending"),
    published: boolean("published").notNull().default(false),
    isDemo: boolean("is_demo").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("doctors_geo_idx").on(t.lat, t.lng), index("doctors_spec_idx").on(t.specializationId)],
);

export const doctorAppointments = mysqlTable(
  "doctor_appointments",
  {
    id: id(),
    code: varchar("code", { length: 20 }).notNull().unique(),
    doctorId: ref("doctor_id")
      .notNull()
      .references(() => doctors.id),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    patientName: varchar("patient_name", { length: 120 }).notNull(),
    patientPhone: varchar("patient_phone", { length: 20 }).notNull(),
    date: date("date", { mode: "string" }).notNull(),
    time: varchar("time", { length: 5 }).notNull(),
    reason: varchar("reason", { length: 255 }),
    status: mysqlEnum("status", ["requested", "confirmed", "completed", "cancelled", "no_show"]).notNull().default("requested"),
    fee: money("fee").notNull(),
    serviceFee: money("service_fee").notNull().default("0.00"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("appt_doctor_slot_uq").on(t.doctorId, t.date, t.time), index("appt_user_idx").on(t.userId)],
);

/* ------------------------------------------------------------------ CMS */

export const blogCategories = mysqlTable("blog_categories", {
  id: id(),
  name: varchar("name", { length: 80 }).notNull(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
});

export const blogPosts = mysqlTable(
  "blog_posts",
  {
    id: id(),
    slug: varchar("slug", { length: 180 }).notNull().unique(),
    title: varchar("title", { length: 200 }).notNull(),
    excerpt: varchar("excerpt", { length: 400 }).notNull(),
    body: text("body").notNull(),
    categoryId: ref("category_id")
      .notNull()
      .references(() => blogCategories.id),
    tags: varchar("tags", { length: 255 }),
    imageUrl: varchar("image_url", { length: 255 }),
    authorName: varchar("author_name", { length: 120 }).notNull(),
    authorBio: varchar("author_bio", { length: 255 }),
    reviewerName: varchar("reviewer_name", { length: 120 }),
    reviewerCredentials: varchar("reviewer_credentials", { length: 160 }),
    status: mysqlEnum("status", ["draft", "in_review", "approved", "published", "archived"]).notNull().default("draft"),
    publishAt: datetime("publish_at"),
    medicallyReviewedAt: datetime("medically_reviewed_at"),
    nextReviewDate: date("next_review_date", { mode: "string" }),
    seoTitle: varchar("seo_title", { length: 200 }),
    seoDescription: varchar("seo_description", { length: 300 }),
    isDemo: boolean("is_demo").notNull().default(true),
    createdBy: ref("created_by"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("blog_status_idx").on(t.status, t.publishAt)],
);

export const banners = mysqlTable("banners", {
  id: id(),
  title: varchar("title", { length: 120 }).notNull(),
  subtitle: varchar("subtitle", { length: 200 }),
  cta: varchar("cta", { length: 40 }),
  href: varchar("href", { length: 200 }).notNull(),
  tone: varchar("tone", { length: 20 }).notNull().default("green"),
  sortOrder: int("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

/* ------------------------------------------------------------------ ops */

export const notifications = mysqlTable(
  "notifications",
  {
    id: id(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    channel: mysqlEnum("channel", ["in_app", "push", "sms", "email", "whatsapp"]).notNull(),
    template: varchar("template", { length: 60 }).notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    body: varchar("body", { length: 500 }).notNull(),
    link: varchar("link", { length: 200 }),
    status: mysqlEnum("status", ["queued", "sent", "failed"]).notNull().default("queued"),
    attempts: int("attempts").notNull().default(0),
    readAt: datetime("read_at"),
    createdAt: createdAt(),
  },
  (t) => [index("notif_user_idx").on(t.userId, t.createdAt)],
);

/** A browser that agreed to receive push notifications. */
export const pushSubscriptions = mysqlTable(
  "push_subscriptions",
  {
    id: id(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** SHA-256 of the endpoint, which is too long for a unique index. */
    endpointHash: varchar("endpoint_hash", { length: 64 }).notNull(),
    endpoint: varchar("endpoint", { length: 1000 }).notNull(),
    p256dh: varchar("p256dh", { length: 160 }).notNull(),
    auth: varchar("auth", { length: 80 }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("push_endpoint_uq").on(t.endpointHash), index("push_user_idx").on(t.userId)],
);

/** Native mobile app device tokens (FCM) for Android/iOS lock-screen and heads-up push notifications. */
export const devicePushTokens = mysqlTable(
  "device_push_tokens",
  {
    id: id(),
    userId: ref("user_id").references(() => users.id, { onDelete: "set null" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    token: varchar("token", { length: 512 }).notNull(),
    platform: mysqlEnum("platform", ["android", "ios"]).notNull().default("android"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("device_token_uq").on(t.tokenHash), index("device_user_idx").on(t.userId)],
);

/** Refill reminder of one customer for one product. When it finishes is worked out from past orders (core/refills.ts). */
export const refillSubscriptions = mysqlTable(
  "refill_subscriptions",
  {
    id: id(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: ref("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    active: boolean("active").notNull().default(true),
    /** Days one order lasts, when the customer corrected the guess. */
    cycleDays: int("cycle_days"),
    /** Finish date of the last reminder and how many were sent for it, so that no reminder is repeated. */
    remindedFor: date("reminded_for", { mode: "string" }),
    remindedStage: int("reminded_stage").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("refill_user_product_uq").on(t.userId, t.productId), index("refill_active_idx").on(t.active, t.userId)],
);

/** How a customer wants refill reminders, and the discount the admin gives them on subscribed products. */
export const refillPreferences = mysqlTable("refill_preferences", {
  userId: ref("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  sms: boolean("sms").notNull().default(true),
  email: boolean("email").notNull().default(false),
  whatsapp: boolean("whatsapp").notNull().default(false),
  push: boolean("push").notNull().default(true),
  discountPct: decimal("discount_pct", { precision: 5, scale: 2 }).notNull().default("0.00"),
  invitedAt: datetime("invited_at"),
  updatedAt: updatedAt(),
});

/** Which doctors may take calls for prescriptions (admin) and who is ready now (doctor). */
export const doctorCallSettings = mysqlTable("doctor_call_settings", {
  doctorId: ref("doctor_id")
    .primaryKey()
    .references(() => doctors.id, { onDelete: "cascade" }),
  allowed: boolean("allowed").notNull().default(false),
  online: boolean("online").notNull().default(false),
  updatedAt: updatedAt(),
});

/** A call by a doctor for an order without a prescription, and what the doctor prescribed (core/consults.ts). */
export const doctorConsults = mysqlTable(
  "doctor_consults",
  {
    id: id(),
    orderId: ref("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    prescriptionId: ref("prescription_id")
      .notNull()
      .references(() => prescriptions.id, { onDelete: "cascade" }),
    phone: varchar("phone", { length: 20 }).notNull(),
    status: mysqlEnum("status", ["waiting", "calling", "done", "ended"]).notNull().default("waiting"),
    attempts: int("attempts").notNull().default(0),
    doctorId: ref("doctor_id").references(() => doctors.id),
    /** As they were at the time of the call. */
    doctorName: varchar("doctor_name", { length: 120 }),
    doctorQualifications: varchar("doctor_qualifications", { length: 200 }),
    doctorRegistration: varchar("doctor_registration", { length: 60 }),
    doctorPhone: varchar("doctor_phone", { length: 20 }),
    takenAt: datetime("taken_at"),
    issuedAt: datetime("issued_at"),
    patientName: varchar("patient_name", { length: 120 }),
    patientAge: int("patient_age"),
    patientSex: mysqlEnum("patient_sex", ["male", "female", "other"]),
    complaint: varchar("complaint", { length: 500 }),
    diagnosis: varchar("diagnosis", { length: 500 }),
    medicines: json("medicines").$type<{ name: string; qty: number; dose: string; days: number }[]>(),
    advice: varchar("advice", { length: 1000 }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("consult_order_uq").on(t.orderId), uniqueIndex("consult_rx_uq").on(t.prescriptionId), index("consult_status_idx").on(t.status), index("consult_doctor_idx").on(t.doctorId, t.status)],
);

/** What a customer won on the wheel after an order (core/spin.ts). It works once, for that customer, after the order is delivered. */
export const spinGifts = mysqlTable(
  "spin_gifts",
  {
    id: id(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The order that gave the spin: one spin per order. */
    orderId: ref("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 30 }).notNull(),
    /** Id of the gift in the settings, to count its monthly limit. */
    giftKey: varchar("gift_key", { length: 40 }).notNull(),
    kind: mysqlEnum("kind", ["coupon", "cart", "free_delivery"]).notNull(),
    type: mysqlEnum("type", ["percent", "flat"]).notNull().default("flat"),
    value: money("value").notNull().default("0.00"),
    maxDiscount: money("max_discount"),
    minOrder: money("min_order").notNull().default("0.00"),
    /** The most this gift can cost; counts towards the monthly budget until it is used or has expired. */
    maxCost: money("max_cost").notNull().default("0.00"),
    expiresAt: datetime("expires_at").notNull(),
    usedOrderId: ref("used_order_id"),
    usedCost: money("used_cost"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("spin_gift_order_uq").on(t.orderId), uniqueIndex("spin_gift_code_uq").on(t.code), index("spin_gift_user_idx").on(t.userId, t.usedOrderId), index("spin_gift_created_idx").on(t.createdAt), index("spin_gift_used_idx").on(t.usedOrderId)],
);

export const supportTickets = mysqlTable(
  "support_tickets",
  {
    id: id(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    orderId: ref("order_id"),
    category: varchar("category", { length: 40 }).notNull(),
    subject: varchar("subject", { length: 160 }).notNull(),
    message: text("message").notNull(),
    status: mysqlEnum("status", ["open", "in_progress", "resolved", "closed"]).notNull().default("open"),
    assignedTo: ref("assigned_to"),
    resolution: varchar("resolution", { length: 500 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("tickets_status_idx").on(t.status)],
);

export const auditLogs = mysqlTable(
  "audit_logs",
  {
    id: id(),
    actorId: ref("actor_id"),
    actorRole: varchar("actor_role", { length: 20 }),
    action: varchar("action", { length: 80 }).notNull(),
    entity: varchar("entity", { length: 40 }).notNull(),
    entityId: varchar("entity_id", { length: 40 }),
    meta: json("meta").$type<Record<string, unknown> | null>(),
    ip: varchar("ip", { length: 64 }),
    createdAt: createdAt(),
  },
  (t) => [index("audit_entity_idx").on(t.entity, t.entityId), index("audit_created_idx").on(t.createdAt)],
);

export const settings = mysqlTable("settings", {
  key: varchar("key", { length: 80 }).primaryKey(),
  value: json("value").notNull(),
  description: varchar("description", { length: 255 }),
  updatedAt: updatedAt(),
});

export const legalDocuments = mysqlTable("legal_documents", {
  slug: varchar("slug", { length: 60 }).primaryKey(),
  title: varchar("title", { length: 120 }).notNull(),
  body: text("body").notNull(),
  status: mysqlEnum("status", ["draft_requires_legal_review", "approved"]).notNull().default("draft_requires_legal_review"),
  updatedAt: updatedAt(),
});

export const _sqlHelpers = { now: sql`CURRENT_TIMESTAMP` };
