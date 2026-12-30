import { db, settings } from "@medical/database";
import { eq } from "drizzle-orm";
import type { CheckoutConfig } from "./fees";
import { DEFAULT_OPERATIONS, type OperationsSettings } from "./operations";
import { DEFAULT_HOME, DEFAULT_THEMES, type HomeSettings, type StorefrontSettings } from "./storefront";

export const SOCIAL_NETWORKS = ["facebook", "instagram", "snapchat", "linkedin"] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];

export const APP_ICON_PRESETS = [
  { id: "default", label: "Default", group: "core", bg: "#1f9d5c", fg: "#ffffff", thumb: "" },
  { id: "festive", label: "Festive Gold", group: "core", bg: "#d97706", fg: "#ffffff", thumb: "" },
  { id: "dark", label: "Dark", group: "core", bg: "#0f172a", fg: "#34d399", thumb: "" },
  { id: "care", label: "Care Teal", group: "core", bg: "#0f766e", fg: "#ffffff", thumb: "" },
  { id: "diwali", label: "Diwali", group: "festival", bg: "#2e1065", fg: "#facc15", thumb: "/app-icons/diwali.png" },
  { id: "holi", label: "Holi", group: "festival", bg: "#db2777", fg: "#ffffff", thumb: "/app-icons/holi.png" },
  { id: "navratri", label: "Navratri", group: "festival", bg: "#c2410c", fg: "#ffffff", thumb: "/app-icons/navratri.png" },
  { id: "dussehra", label: "Dussehra", group: "festival", bg: "#b45309", fg: "#ffffff", thumb: "/app-icons/dussehra.png" },
  { id: "ganesh-chaturthi", label: "Ganesh Chaturthi", group: "festival", bg: "#ea580c", fg: "#ffffff", thumb: "/app-icons/ganesh-chaturthi.png" },
  { id: "janmashtami", label: "Janmashtami", group: "festival", bg: "#1d4ed8", fg: "#ffffff", thumb: "/app-icons/janmashtami.png" },
  { id: "raksha-bandhan", label: "Raksha Bandhan", group: "festival", bg: "#be123c", fg: "#ffffff", thumb: "/app-icons/raksha-bandhan.png" },
  { id: "independence-day", label: "Independence Day", group: "festival", bg: "#15803d", fg: "#ffffff", thumb: "/app-icons/independence-day.png" },
  { id: "republic-day", label: "Republic Day", group: "festival", bg: "#1e3a8a", fg: "#ffffff", thumb: "/app-icons/republic-day.png" },
  { id: "eid", label: "Eid", group: "festival", bg: "#065f46", fg: "#fef08a", thumb: "/app-icons/eid.png" },
  { id: "christmas", label: "Christmas", group: "festival", bg: "#991b1b", fg: "#ffffff", thumb: "/app-icons/christmas.png" },
  { id: "new-year", label: "New Year", group: "festival", bg: "#111827", fg: "#fbbf24", thumb: "/app-icons/new-year.png" },
  { id: "makar-sankranti", label: "Makar Sankranti", group: "festival", bg: "#0284c7", fg: "#ffffff", thumb: "/app-icons/makar-sankranti.png" },
  { id: "guru-nanak-jayanti", label: "Guru Nanak Jayanti", group: "festival", bg: "#d97706", fg: "#ffffff", thumb: "/app-icons/guru-nanak-jayanti.png" },
  { id: "spring", label: "Spring", group: "season", bg: "#16a34a", fg: "#ffffff", thumb: "/app-icons/spring.png" },
  { id: "summer", label: "Summer", group: "season", bg: "#eab308", fg: "#1f2937", thumb: "/app-icons/summer.png" },
  { id: "monsoon", label: "Monsoon", group: "season", bg: "#0369a1", fg: "#ffffff", thumb: "/app-icons/monsoon.png" },
  { id: "autumn", label: "Autumn", group: "season", bg: "#b45309", fg: "#ffffff", thumb: "/app-icons/autumn.png" },
  { id: "pre-winter", label: "Pre-Winter", group: "season", bg: "#334155", fg: "#e2e8f0", thumb: "/app-icons/pre-winter.png" },
  { id: "winter", label: "Winter", group: "season", bg: "#1e40af", fg: "#ffffff", thumb: "/app-icons/winter.png" },
] as const;

export type AppIconPreset = (typeof APP_ICON_PRESETS)[number]["id"];
export const APP_ICON_PRESET_IDS = APP_ICON_PRESETS.map((p) => p.id) as unknown as readonly [AppIconPreset, ...AppIconPreset[]];

export interface SpinGift {
  id: string;
  /** coupon: the customer gets a code. cart and free_delivery: applied to the next cart by itself. */
  kind: "coupon" | "cart" | "free_delivery";
  type: "percent" | "flat";
  value: number;
  /** Most ₹ a percent gift takes off. */
  maxDiscount: number;
  minOrder: number;
  /** Chance in percent; all gifts together make 100. */
  chance: number;
  monthlyLimit: number | null;
}

export interface SpinSettings {
  enabled: boolean;
  /** When it was switched on: older orders get no spin. */
  since: string | null;
  /** ₹ of items an order needs for a spin (0 = every order). */
  minOrder: number;
  validDays: number;
  monthlyBudget: number;
  gifts: SpinGift[];
}

/** Off until the admin switches it on. */
export const DEFAULT_SPIN: SpinSettings = {
  enabled: false,
  since: null,
  minOrder: 0,
  validDays: 30,
  monthlyBudget: 10_000,
  gifts: [
    { id: "free-delivery", kind: "free_delivery", type: "flat", value: 0, maxDiscount: 0, minOrder: 0, chance: 35, monthlyLimit: null },
    { id: "flat-50", kind: "cart", type: "flat", value: 50, maxDiscount: 0, minOrder: 499, chance: 30, monthlyLimit: null },
    { id: "percent-5", kind: "cart", type: "percent", value: 5, maxDiscount: 50, minOrder: 0, chance: 20, monthlyLimit: null },
    { id: "percent-10", kind: "coupon", type: "percent", value: 10, maxDiscount: 100, minOrder: 0, chance: 12, monthlyLimit: 200 },
    { id: "flat-100", kind: "coupon", type: "flat", value: 100, maxDiscount: 0, minOrder: 999, chance: 3, monthlyLimit: 20 },
  ],
};

export interface AppUpdateConfig {
  minVersionCode?: number;
  latestVersionCode?: number;
  updateUrl?: string;
  updateMessage?: string;
}

export interface AppSettings {
  brand: { name: string; tagline: string; supportPhone: string; supportEmail: string; /** Mobile number for WhatsApp ("" = not offered). */ supportWhatsapp: string; grievanceOfficer: string };
  /** Links to the social media pages, shown as icons in the footer ("" = no icon). Edited in Admin → settings. */
  social: Record<SocialNetwork, string>;
  service: {
    maxRadiusKm: number;
    /** Village PIN codes are wider than the usual radius: how far (straight line) a pharmacy goes inside a PIN code whose centre it covers. */
    pinReachKm: number;
    defaultCity: string;
    timeZone: string;
  };
  assignment: {
    vendorAcceptSeconds: number;
    deliveryOfferSeconds: number;
    maxVendorAttempts: number;
    /** When no pharmacy accepts: cancel and refund, or keep the order for an admin to assign. */
    noVendor: "cancel" | "admin";
    partnerSearchKm: number;
    /** "all": ask all riders nearby together, the first to accept gets the order. "one": the nearest first, then the next. */
    partnerMode: "all" | "one";
    /** Most riders asked together. */
    partnersAtOnce: number;
    /** How often the same rider is asked again for an order without answering. */
    partnerRounds: number;
    /** An online rider counts as available for this long after the last sign of life; a phone in the pocket sends none. */
    partnerSeenMinutes: number;
    /** Also send new orders to pharmacies and riders on WhatsApp (OpenWA). */
    whatsapp: boolean;
    weights: { distance: number; price: number; prep: number; rating: number };
  };
  checkout: CheckoutConfig;
  /** Optional round-up donation offered in the cart. Configure the cause in Admin → settings. */
  donation: { enabled: boolean; title: string; description: string; amount: number; maxAmount: number };
  commission: { defaultPct: number; labBookingPct: number; appointmentServiceFee: number };
  cod: { enabled: boolean; maxOrderValue: number };
  weather: { badWeather: boolean };
  retention: { prescriptionsDays: number; locationPingsDays: number; auditLogsDays: number };
  /** Festival themes, home page layout and picture overrides: see storefront.ts. Edited in Admin → Home page & themes. */
  storefront: StorefrontSettings;
  home: HomeSettings;
  images: Record<string, string>;
  /** Surge charge and order stop: see operations.ts. Edited in Admin → Surge & orders. */
  operations: OperationsSettings;
  /** Refill reminders: see refills.ts. Edited in Admin → Refill reminders. */
  refills: { enabled: boolean; daysBefore: number; lastDaysBefore: number };
  /** Spin the wheel after an order: see spin.ts. Edited in Admin → Spin the wheel. */
  spin: SpinSettings;
  /** OTP delivery mode (Testing = no SMS sent, returns code; Live = sends real random 6-digit OTP). */
  otp: {
    mode: "test" | "live";
    provider: "fast2sms" | "msg91" | "whatsapp" | "openwa";
    googleEnabled?: boolean;
  };
  /** Online payment mode: Dev (sandbox simulate buttons) vs Live (Direct UPI QR/intent or Razorpay Checkout). */
  payments: {
    mode: "dev" | "live";
    provider: "upi_direct" | "razorpay";
    upiId: string;
    upiName: string;
  };
  /** Mobile app branding: animated splash screen & pre-bundled Android launcher icon preset. */
  app: {
    iconPreset: AppIconPreset;
    appIconUrl: string;
    appIcon192Url: string;
    splashBg: string;
    splashLogoUrl: string;
    splashLottieUrl: string;
    splashTagline: string;
    minVersionCode?: number;
    latestVersionCode?: number;
    updateUrl?: string;
    updateMessage?: string;
    delivery?: AppUpdateConfig;
    vendor?: AppUpdateConfig;
  };
}

/** Contact details for customers. The built-in examples are never shown: nobody would answer there. */
export function shownContact(b: AppSettings["brand"]) {
  const real = (v: string, example: string) => (v.trim() && v.trim() !== example ? v.trim() : null);
  return { phone: real(b.supportPhone, DEFAULT_SETTINGS.brand.supportPhone), email: real(b.supportEmail, DEFAULT_SETTINGS.brand.supportEmail), whatsapp: real(b.supportWhatsapp ?? "", "") };
}

/** Keys with their own editor and strict validation; the generic settings editor must not write them. */
export const OWN_EDITOR_KEYS = ["storefront", "home", "images", "operations", "refills", "spin", "social", "app", "otp", "service", "assignment", "checkout", "payments"] as const;

export const DEFAULT_SETTINGS: AppSettings = {
  brand: {
    name: process.env.NEXT_PUBLIC_BRAND_NAME ?? "Nearwell",
    tagline: "Medicines, lab tests & doctors near you",
    supportPhone: "1800-000-0000",
    supportEmail: "support@example.com",
    supportWhatsapp: "",
    grievanceOfficer: "Grievance Officer (to be appointed)",
  },
  social: { facebook: "", instagram: "", snapchat: "", linkedin: "" },
  service: { maxRadiusKm: 6, pinReachKm: 12, defaultCity: "kheri", timeZone: "Asia/Kolkata" },
  assignment: {
    vendorAcceptSeconds: 120,
    deliveryOfferSeconds: 45,
    maxVendorAttempts: 5,
    noVendor: "admin",
    partnerSearchKm: 6,
    partnerMode: "all",
    partnersAtOnce: 10,
    partnerRounds: 5,
    partnerSeenMinutes: 60,
    whatsapp: false,
    weights: { distance: 0.4, price: 0.25, prep: 0.15, rating: 0.2 },
  },
  checkout: {
    deliveryFee: { base: 25, includedKm: 2, perKm: 6, freeAbove: 499, maxFee: 60 },
    platformFee: 5,
    platformFeeGstPct: 18,
    smallCart: { below: 99, fee: 25 },
  },
  donation: {
    enabled: true,
    title: "Medicine help donation",
    description: "Add a small amount to help families who can't afford essential medicines. 100% of it goes to this cause.",
    amount: 1,
    maxAmount: 50,
  },
  commission: { defaultPct: 10, labBookingPct: 15, appointmentServiceFee: 0 },
  cod: { enabled: true, maxOrderValue: 2000 },
  weather: { badWeather: false },
  retention: { prescriptionsDays: 1095, locationPingsDays: 90, auditLogsDays: 1825 },
  storefront: { mode: "auto", themes: DEFAULT_THEMES },
  home: DEFAULT_HOME,
  images: {},
  operations: DEFAULT_OPERATIONS,
  refills: { enabled: true, daysBefore: 5, lastDaysBefore: 1 },
  spin: DEFAULT_SPIN,
  otp: {
    mode: "test",
    provider: "fast2sms",
    googleEnabled: true,
  },
  payments: {
    mode: "dev",
    provider: "upi_direct",
    upiId: "",
    upiName: process.env.NEXT_PUBLIC_BRAND_NAME ?? "Nearwell",
  },
  app: {
    iconPreset: "default",
    appIconUrl: "",
    appIcon192Url: "",
    splashBg: "#1f9d5c",
    splashLogoUrl: "",
    splashLottieUrl: "",
    splashTagline: "Medicines, lab tests & doctors near you",
    minVersionCode: 0,
    latestVersionCode: 0,
    updateUrl: "",
    updateMessage: "A new version of Nearwell is available with improvements and bug fixes.",
    delivery: {
      minVersionCode: 0,
      latestVersionCode: 0,
      updateUrl: "",
      updateMessage: "A new version of Nearwell Delivery is available with improvements and bug fixes.",
    },
    vendor: {
      minVersionCode: 0,
      latestVersionCode: 0,
      updateUrl: "",
      updateMessage: "A new version of Nearwell Vendor is available with improvements and bug fixes.",
    },
  },
};

type Key = keyof AppSettings;
/* On globalThis, because Next.js loads this module separately for pages and API routes: an admin change must clear both. */
const g = globalThis as unknown as { __medicalSettings?: Map<Key, { at: number; value: unknown }> };
const cache = (g.__medicalSettings ??= new Map());
const TTL = 60_000;

export async function getSetting<K extends Key>(key: K): Promise<AppSettings[K]> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value as AppSettings[K];
  let value: AppSettings[K] = DEFAULT_SETTINGS[key];
  try {
    const [row] = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
    if (row) {
      const v = typeof row.value === "string" ? JSON.parse(row.value) : row.value;
      value = { ...(DEFAULT_SETTINGS[key] as object), ...(v as object) } as AppSettings[K];
    }
  } catch {
    /* DB unavailable: defaults */
  }
  cache.set(key, { at: Date.now(), value });
  return value;
}

export async function setSetting<K extends Key>(key: K, value: AppSettings[K]): Promise<void> {
  await db
    .insert(settings)
    .values({ key, value })
    .onDuplicateKeyUpdate({ set: { value } });
  cache.delete(key);
}

export function clearSettingsCache() {
  cache.clear();
}
