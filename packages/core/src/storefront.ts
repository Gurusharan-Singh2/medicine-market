/**
 * Storefront content managed in Admin → Home page & themes: festival themes, home page sections and pictures.
 * Everything is stored as JSON in the `settings` table (keys `storefront`, `home`, `images`), so it needs no schema change;
 * the defaults below apply until an admin saves something.
 */
import type { AppSettings } from "./settings";

export interface ThemeTile {
  title: string;
  href: string;
  /** Empty: the picture of the category the tile links to. */
  image: string;
  /** Empty: "Up to N% off", worked out from real prices when the tile links to a category. */
  tag: string;
}

/** Festival block on phones: category tags hanging under the title and picture, or white tags that each show their discount. */
export type ThemeLayout = "picture" | "tags";

export interface StoreTheme {
  id: string;
  name: string;
  enabled: boolean;
  /** Inclusive dates, YYYY-MM-DD in the business time zone. */
  startsOn: string;
  endsOn: string;
  /** `card` is not used by the website; kept for the mobile apps. */
  colors: { from: string; to: string; card: string; accent: string };
  /** Read these two through `themeLook`: themes saved before they existed do not have them. */
  layout?: ThemeLayout;
  /** Snow falling behind the header and the festival block. */
  snow?: boolean;
  /** Festival picture beside the title ("picture" layout). */
  art: string;
  title: string;
  /** Shown under the title when there is no discount to show ("picture" layout). */
  subtitle: string;
  /** Not shown on the website (the whole banner is a link); kept for the mobile apps. */
  cta: string;
  href: string;
  /** Strip above the header on phones. Empty title: the free delivery threshold from Settings. */
  notice: { enabled: boolean; title: string; text: string };
  /** Not shown on the website; kept for the mobile apps, like `promo`. */
  showCoupons: boolean;
  tiles: ThemeTile[];
  promo: { enabled: boolean; title: string; text: string; cta: string; href: string; image: string };
}

export interface StorefrontSettings {
  /** "auto" follows the dates, "off" shows no theme, anything else is the id of a theme to show now. */
  mode: string;
  themes: StoreTheme[];
}

export const HOME_SECTION_TYPES = ["slider", "services", "categories", "topSelling", "products", "deals", "reorder", "frequent", "trust", "labTests", "packages", "doctors", "articles", "recent", "feed"] as const;
export type HomeSectionType = (typeof HOME_SECTION_TYPES)[number];

export interface HomeSection {
  id: string;
  type: HomeSectionType;
  title: string;
  sub: string;
  /** Category slug, for "products" sections. */
  category: string;
  limit: number;
  enabled: boolean;
}

export type Tone = "green" | "teal" | "blue" | "pink" | "amber";
export interface HomeService {
  label: string;
  sub: string;
  href: string;
  image: string;
  tone: Tone;
  enabled: boolean;
}

export interface HomeSettings {
  sections: HomeSection[];
  services: HomeService[];
}

/* ----------------------------------------------------------------- defaults */

const tile = (title: string, category: string): ThemeTile => ({ title, href: `/medicines/category/${category}`, image: "", tag: "" });
const RX_PROMO = { enabled: true, title: "Have a prescription?", text: "Upload it and a pharmacist will verify it.", cta: "Upload", href: "/prescriptions/upload", image: "/health/services/upload-rx.svg" };
const base = { enabled: true, notice: { enabled: true, title: "", text: "" }, showCoupons: true, promo: RX_PROMO };

export const DEFAULT_THEMES: StoreTheme[] = [
  {
    ...base, id: "christmas", name: "Christmas", layout: "picture", snow: true, startsOn: "2026-12-18", endsOn: "2026-12-26", colors: { from: "#8c0a14", to: "#5e060d", card: "#0f4a35", accent: "#f3c969" }, art: "/themes/christmas.svg",
    title: "Merry Christmas", subtitle: "Stay warm and well this festive season", cta: "Shop now", href: "/medicines?sort=discount",
    tiles: [tile("Vitamins", "vitamins-supplements"), tile("Cold & cough", "cold-cough"), tile("Skin care", "skin-care"), tile("Baby care", "baby-mother-care"), tile("Digestion", "stomach-digestion")],
  },
  {
    ...base, id: "new-year", name: "New Year", layout: "picture", snow: false, startsOn: "2026-12-27", endsOn: "2027-01-05", colors: { from: "#20246b", to: "#131643", card: "#2f3590", accent: "#f3c969" }, art: "/themes/new-year.svg",
    title: "Happy New Year", subtitle: "Start the year with a healthy routine", cta: "Book a checkup", href: "/health-packages",
    tiles: [tile("Fitness & nutrition", "fitness-nutrition"), tile("Vitamins", "vitamins-supplements"), tile("Health devices", "healthcare-devices"), tile("Personal care", "personal-care"), tile("Ayurveda", "ayurveda")],
  },
  {
    ...base, id: "winter-care", name: "Winter care", layout: "picture", snow: true, startsOn: "2027-01-06", endsOn: "2027-02-15", colors: { from: "#1f629f", to: "#143f6b", card: "#2f7cc0", accent: "#ffffff" }, art: "/themes/winter-care.svg",
    title: "Winter care", subtitle: "Everyday essentials for the cold months", cta: "Shop now", href: "/medicines/category/cold-cough",
    tiles: [tile("Cold & cough", "cold-cough"), tile("Skin care", "skin-care"), tile("Vitamins", "vitamins-supplements"), tile("Pain & fever", "pain-fever"), tile("Elderly care", "elderly-care")],
  },
  {
    ...base, id: "monsoon", name: "Monsoon", layout: "picture", snow: false, startsOn: "2027-07-01", endsOn: "2027-08-31", colors: { from: "#0e6573", to: "#08414b", card: "#178292", accent: "#bdf0e6" }, art: "/themes/monsoon.svg",
    title: "Monsoon ready", subtitle: "Essentials for the rainy season", cta: "Shop now", href: "/medicines/category/first-aid",
    tiles: [tile("First aid", "first-aid"), tile("Cold & cough", "cold-cough"), tile("Digestion", "stomach-digestion"), tile("Allergy", "allergy"), tile("Personal care", "personal-care")],
  },
  {
    ...base, id: "diwali", name: "Diwali", layout: "tags", snow: false, startsOn: "2027-10-22", endsOn: "2027-10-31", colors: { from: "#581a68", to: "#35103f", card: "#7a2a86", accent: "#ffcf5c" }, art: "/themes/diwali.svg",
    title: "Happy Diwali", subtitle: "Light up the season with good health", cta: "Shop now", href: "/medicines?sort=discount",
    tiles: [tile("Skin care", "skin-care"), tile("Eye & ear care", "eye-ear-care"), tile("Digestion", "stomach-digestion"), tile("First aid", "first-aid"), tile("Personal care", "personal-care")],
  },
];

const section = (id: string, type: HomeSectionType, title = "", sub = "", extra: Partial<HomeSection> = {}): HomeSection => ({ id, type, title, sub, category: "", limit: 12, enabled: true, ...extra });
const products = (category: string, title: string, sub = "") => section(`products-${category}`, "products", title, sub, { category });

/** Categories on the home page; "Show all" makes it 20, two full rows on a wide screen. Home pages saved before had 11. */
const CATEGORIES = 19;

const FEED = section("feed", "feed", "More for you", "Popular medicines and health products");

export const DEFAULT_HOME: HomeSettings = {
  sections: [
    section("slider", "slider"),
    section("services", "services"),
    section("categories", "categories", "Shop by category", "", { limit: CATEGORIES }),
    section("top-selling", "topSelling", "Top selling", "Most ordered in the last 30 days"),
    products("cold-cough", "Cold, cough & fever"),
    products("bone-joint-muscle-care", "Pain relief & joint care"),
    section("deals", "deals", "Top offers", "Biggest discounts near you"),
    section("reorder", "reorder", "Reorder your medicines", "From your previous orders"),
    section("frequent", "frequent", "Frequently purchased"),
    section("trust", "trust"),
    products("first-aid", "Healthcare essentials"),
    products("diabetes-care", "Diabetes care"),
    products("baby-mother-care", "Baby & mother care"),
    products("vitamins-supplements", "Vitamins & supplements"),
    products("personal-care", "Personal care"),
    products("sexual-wellness", "Sexual wellness", "Condoms, lubricants, tests & intimate care"),
    products("ayurveda", "Ayurveda"),
    section("lab-tests", "labTests", "Popular lab tests", "Home sample collection available"),
    section("packages", "packages", "Health checkup packages", "", { limit: 3 }),
    section("doctors", "doctors", "Find doctors near you", "", { limit: 8 }),
    section("articles", "articles", "Wellness reads", "", { limit: 4 }),
    section("recent", "recent"),
    FEED,
  ],
  services: [
    { label: "Medicines", sub: "From pharmacies near you", href: "/medicines", image: "/health/services/medicines.svg", tone: "green", enabled: true },
    { label: "Lab tests", sub: "Home sample collection", href: "/lab-tests", image: "/health/labs/blood.svg", tone: "teal", enabled: true },
    { label: "Doctors", sub: "Book a clinic visit", href: "/doctors", image: "/health/doctors/general-physician.svg", tone: "blue", enabled: true },
    { label: "Upload prescription", sub: "Verified by a pharmacist", href: "/prescriptions/upload", image: "/health/services/upload-rx.svg", tone: "amber", enabled: true },
  ],
};

/** All sections in order. The product feed never ends, so it is always last; home pages saved before it existed get it too. */
export function homeSections(home: HomeSettings): HomeSection[] {
  const shown = home.sections.filter((s) => s.type !== "feed").map((s) => (s.type === "categories" && s.limit === 11 ? { ...s, limit: CATEGORIES } : s));
  return [...shown, home.sections.find((s) => s.type === "feed") ?? FEED];
}

/* ------------------------------------------------------------------- themes */

/** Layout and snow of a theme. A theme saved without them gets those of the built-in theme with the same id. */
export function themeLook(t: StoreTheme): { layout: ThemeLayout; snow: boolean } {
  const base = DEFAULT_THEMES.find((d) => d.id === t.id);
  return { layout: t.layout ?? base?.layout ?? "picture", snow: t.snow ?? base?.snow ?? false };
}

/** The theme to show today, or null. Overlapping dates: the theme that started last wins. */
export function pickTheme(s: StorefrontSettings, now = new Date(), timeZone = "Asia/Kolkata"): StoreTheme | null {
  if (s.mode === "off") return null;
  if (s.mode !== "auto") return s.themes.find((t) => t.id === s.mode) ?? null;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
  return s.themes.filter((t) => t.enabled && t.startsOn <= today && today <= t.endsOn).sort((a, b) => b.startsOn.localeCompare(a.startsOn))[0] ?? null;
}

/* ----------------------------------------------------------------- pictures */

const files = (kind: string, dir: string, names: string[]) => names.map((n) => [`${kind}:${n}`, `${dir}/${n}.svg`] as const);

/** Built-in pictures. An admin upload for the same key (settings → `images`) replaces them. */
export const DEFAULT_IMAGES: Record<string, string> = Object.fromEntries([
  ...files("category", "/categories", [
    "pain-fever", "cold-cough", "diabetes-care", "heart-care", "antibiotics", "stomach-digestion", "vitamins-supplements", "personal-care", "skin-care", "baby-mother-care", "ayurveda", "healthcare-devices", "first-aid",
    "eye-ear-care", "oral-care", "allergy", "thyroid-care", "womens-health", "elderly-care", "fitness-nutrition", "sexual-wellness", "condoms", "lubricants-gels", "pregnancy-ovulation-tests", "intimate-hygiene", "homeopathy", "bone-joint-muscle-care", "hair-care", "men-care", "pet-care", "pollution-essentials", "protein-supplements",
  ]),
  ...files("lab", "/health/labs", ["blood", "thyroid", "liver", "kidney", "urine", "infection", "hormones", "bone", "stool"]),
  ...files("specialty", "/health/doctors", ["general-physician", "gynaecologist", "orthopaedist", "ent-specialist", "dentist", "ophthalmologist", "psychiatrist", "gastroenterologist"]),
  ...files("article", "/health/articles", ["general-health", "diabetes", "heart-health", "nutrition", "fitness", "mental-wellness", "child-care", "senior-citizen-health", "seasonal-illnesses", "ayurveda", "preventive-healthcare"]),
  ["article:women-s-health", "/health/articles/womens-health.svg"],
  ["article:men-s-health", "/health/articles/mens-health.svg"],
  ["lab:diabetes", "/categories/diabetes-care.svg"],
  ["lab:heart", "/categories/heart-care.svg"],
  ["lab:vitamins", "/categories/vitamins-supplements.svg"],
  ["specialty:paediatrician", "/categories/baby-mother-care.svg"],
  ["specialty:dermatologist", "/categories/skin-care.svg"],
  ["specialty:cardiologist", "/categories/heart-care.svg"],
  ["specialty:diabetologist", "/categories/diabetes-care.svg"],
  ["offer:percent", "/banners/offer-percent.svg"],
  ["offer:flat", "/banners/offer-flat.svg"],
  // Other names shops use for the same shelves.
  ["category:ayurvedic-wellness", "/categories/ayurveda.svg"],
  ["category:cardiac-care", "/categories/heart-care.svg"],
  ["category:food-nutrition", "/categories/fitness-nutrition.svg"],
  ["category:gut-care", "/categories/stomach-digestion.svg"],
  ["category:monitoring-devices", "/categories/healthcare-devices.svg"],
  ["category:baby-care", "/categories/baby-mother-care.svg"],
  ["category:kidney-care", "/health/labs/kidney.svg"],
  ["category:liver-care", "/health/labs/liver.svg"],
]);

/** Picture for a key such as `category:heart-care` or `banner:3`: the admin's upload, else the built-in one, else null. */
export function imageFor(images: AppSettings["images"], key: string): string | null {
  return images[key] || DEFAULT_IMAGES[key] || null;
}

/** Built-in banner photos (public/banners/photo): each has a wide file and a "-phone" one. */
const PHOTO_OF_CATEGORY: Record<string, string> = {
  "vitamins-supplements": "vitamins-supplements", "skin-care": "skin-care", "personal-care": "skin-care", "baby-mother-care": "skin-care", "womens-health": "skin-care", "hair-care": "skin-care", "baby-care": "skin-care", "men-care": "skin-care", "protein-supplements": "food-nutrition", ayurveda: "ayurveda", "ayurvedic-wellness": "ayurveda", homeopathy: "homeopathy",
  "heart-care": "cardiac-care", "cardiac-care": "cardiac-care", "healthcare-devices": "monitoring-devices", "monitoring-devices": "monitoring-devices", "diabetes-care": "monitoring-devices", "food-nutrition": "food-nutrition", "fitness-nutrition": "food-nutrition",
  "first-aid": "bone-joint-muscle-care", "bone-joint-muscle-care": "bone-joint-muscle-care", "pain-fever": "medicines", "cold-cough": "medicines", antibiotics: "medicines",
  "sexual-wellness": "sexual-wellness", condoms: "sexual-wellness", "lubricants-gels": "sexual-wellness", "intimate-hygiene": "sexual-wellness",
};
const PHOTO_OF_TONE: Record<string, string> = { green: "pharmacist", teal: "medicines", blue: "monitoring-devices", pink: "skin-care", amber: "vitamins-supplements" };

/** Photo for a banner or offer without a picture of its own: from the page it opens, else from its colour. */
export function bannerPhoto(href: string, tone: string): string {
  const category = /^\/medicines\/category\/([\w-]+)/.exec(href)?.[1] ?? "";
  const name = href.startsWith("/prescriptions") ? "upload-rx" : /^\/(lab-tests|health-packages)/.test(href) ? "lab-tests" : href.startsWith("/doctors") ? "doctors" : /^\/medicines\/?($|[?#])/.test(href) ? "bestsellers" : (PHOTO_OF_CATEGORY[category] ?? PHOTO_OF_TONE[tone] ?? "pharmacist");
  return `/banners/photo/${name}.webp`;
}

/** Picture of a banner: the admin's upload, else a built-in photo. */
export function bannerImage(images: AppSettings["images"], b: { id: number; href: string; tone?: string }): string {
  return images[`banner:${b.id}`] ?? bannerPhoto(b.href, b.tone ?? "green");
}
