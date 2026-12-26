import { db, settings } from "@medical/database";
import { eq } from "drizzle-orm";
import type { CheckoutConfig } from "./fees";
import { DEFAULT_OPERATIONS, type OperationsSettings } from "./operations";
import { DEFAULT_HOME, DEFAULT_THEMES, type HomeSettings, type StorefrontSettings } from "./storefront";

export const SOCIAL_NETWORKS = ["facebook", "instagram", "snapchat", "linkedin"] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];

export interface AppSettings {
  brand: { name: string; tagline: string; supportPhone: string; supportEmail: string; grievanceOfficer: string };
  /** Links to the social media pages, shown as icons in the footer ("" = no icon). Edited in Admin → settings. */
  social: Record<SocialNetwork, string>;
  service: { maxRadiusKm: number; defaultCity: string; timeZone: string };
  assignment: {
    vendorAcceptSeconds: number;
    deliveryOfferSeconds: number;
    maxVendorAttempts: number;
    maxPartnerAttempts: number;
    partnerSearchKm: number;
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
  /** Mobile app branding: animated splash screen & pre-bundled Android launcher icon preset. */
  app: {
    iconPreset: "default" | "festive" | "dark" | "care";
    appIconUrl: string;
    appIcon192Url: string;
    splashBg: string;
    splashLogoUrl: string;
    splashLottieUrl: string;
    splashTagline: string;
  };
}

/** Keys with their own editor and strict validation; the generic settings editor must not write them. */
export const OWN_EDITOR_KEYS = ["storefront", "home", "images", "operations", "refills", "social", "app"] as const;

export const DEFAULT_SETTINGS: AppSettings = {
  brand: {
    name: process.env.NEXT_PUBLIC_BRAND_NAME ?? "Nearwell",
    tagline: "Medicines, lab tests & doctors near you",
    supportPhone: "1800-000-0000",
    supportEmail: "support@example.com",
    grievanceOfficer: "Grievance Officer (to be appointed)",
  },
  social: { facebook: "", instagram: "", snapchat: "", linkedin: "" },
  service: { maxRadiusKm: 6, defaultCity: "lucknow", timeZone: "Asia/Kolkata" },
  assignment: {
    vendorAcceptSeconds: 120,
    deliveryOfferSeconds: 45,
    maxVendorAttempts: 5,
    maxPartnerAttempts: 8,
    partnerSearchKm: 6,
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
    description: "Add a small amount to help families who can't afford essential medicines. 100% is passed to the cause set by the admin.",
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
  app: {
    iconPreset: "default",
    appIconUrl: "",
    appIcon192Url: "",
    splashBg: "#1f9d5c",
    splashLogoUrl: "",
    splashLottieUrl: "",
    splashTagline: "Medicines, lab tests & doctors near you",
  },
};

type Key = keyof AppSettings;
/* On globalThis, because Next.js loads this module separately for pages and API routes: an admin change must clear both. */
const g = globalThis as unknown as { __medicalSettings?: Map<Key, { at: number; value: unknown }> };
const cache = (g.__medicalSettings ??= new Map());
const TTL = 15_000;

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
