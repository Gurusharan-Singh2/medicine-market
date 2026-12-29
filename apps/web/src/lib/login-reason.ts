import { inr } from "@/lib/utils";
import { getDoctor, labsForTest } from "@medical/core";
import { db, labTests } from "@medical/database";
import { eq } from "drizzle-orm";

export interface LoginReason {
  title: string;
  text: string;
  /** The booking that goes on after the login. */
  booking?: { kind: "lab" | "doctor"; name: string; place: string; when: string | null; price: string };
}

/** A booking half made before the login travels in the address: ?lab=3&mode=home&date=2026-12-30&time=09:00 */
export interface Picked {
  lab?: number;
  mode?: "home" | "visit";
  date?: string;
  time?: string;
}

export function readPicked(sp: Record<string, string | string[] | undefined>): Picked {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  return {
    lab: /^\d{1,9}$/.test(one("lab")) ? Number(one("lab")) : undefined,
    mode: one("mode") === "home" || one("mode") === "visit" ? (one("mode") as Picked["mode"]) : undefined,
    date: /^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(one("date")) ? one("date") : undefined,
    time: /^([01]\d|2[0-3]):[0-5]\d$/.test(one("time")) ? one("time") : undefined,
  };
}

function when({ date, time }: Picked): string | null {
  if (!date) return null;
  const day = new Date(`${date}T12:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  if (!time) return day;
  const [h, m] = time.split(":").map(Number) as [number, number];
  return `${day}, ${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

const PAGES: [prefix: string, title: string, text?: string][] = [
  ["/prescriptions/upload", "Sign in to upload your prescription", "Then add a photo or PDF. A pharmacist checks it."],
  ["/checkout", "Sign in to checkout", "Your items stay in the cart."],
  ["/account/orders", "Sign in to see your orders"],
  ["/account/prescriptions", "Sign in to see your prescriptions"],
  ["/account/lab-bookings", "Sign in to see your lab bookings"],
  ["/account/appointments", "Sign in to see your appointments"],
  ["/account/wishlist", "Sign in to see your wishlist"],
  ["/account/addresses", "Sign in to see your addresses"],
];

/** Why the customer is asked to sign in, from the page that comes next. Null: just the welcome. */
export async function loginReason(next: string | undefined): Promise<LoginReason | null> {
  if (!next) return null;
  const url = new URL(next, "http://x");
  const page = PAGES.find(([p]) => url.pathname === p || url.pathname.startsWith(`${p}/`));
  if (page) return { title: page[1], text: page[2] ?? "We send a one-time code." };

  const picked = readPicked(Object.fromEntries(url.searchParams));
  // Only from the "Sign in to book" button; the Login button in the header opens the plain page.
  if (url.hash !== "#book") return null;
  const slug = url.pathname.split("/")[2] ?? "";
  if (url.pathname.startsWith("/lab-tests/")) {
    const [test] = await db.select({ id: labTests.id, name: labTests.name }).from(labTests).where(eq(labTests.slug, slug)).limit(1);
    if (!test) return null;
    const lab = (await labsForTest(test.id)).find((l) => l.id === picked.lab);
    const place = lab ? `${lab.name}${picked.mode === "home" ? ", home collection" : picked.mode === "visit" ? ", lab visit" : ""}` : "";
    return { title: "Sign in to book your test", text: "Your choice is kept.", booking: { kind: "lab", name: test.name, place, when: when(picked), price: lab ? inr(lab.price) : "" } };
  }
  if (url.pathname.startsWith("/doctor/")) {
    const d = await getDoctor(slug);
    if (!d) return null;
    return { title: "Sign in to book your visit", text: "Your choice is kept.", booking: { kind: "doctor", name: d.name, place: `${d.specialization}, ${d.clinicName}`, when: when(picked), price: `${inr(d.fee)}, pay at the clinic` } };
  }
  return null;
}
