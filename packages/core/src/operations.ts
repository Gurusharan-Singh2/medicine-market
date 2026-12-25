/**
 * Live switches for busy times, managed in Admin → Surge & orders (settings key `operations`):
 * a surge charge added to the delivery fee, and a stop on new medicine orders.
 */
import { getSetting } from "./settings";

export interface OperationsSettings {
  surge: {
    enabled: boolean;
    /** ₹ added to the delivery fee, on top of the normal maximum. */
    fee: number;
    /** Orders with items worth this much (₹) or more pay no surge; 0 = every order pays it. */
    avoidAbove: number;
    /** ISO time when surge ends by itself; empty = until switched off. */
    until: string;
    /** Customer message; empty = written from the amounts above. */
    title: string;
    text: string;
  };
  orders: {
    paused: boolean;
    /** ISO time when ordering opens again by itself; empty = until switched on. */
    resumeAt: string;
    title: string;
    text: string;
  };
}

export const DEFAULT_OPERATIONS: OperationsSettings = {
  surge: { enabled: false, fee: 20, avoidAbove: 499, until: "", title: "", text: "" },
  orders: { paused: false, resumeAt: "", title: "", text: "" },
};

export interface Surge {
  fee: number;
  avoidAbove: number;
  title: string;
  text: string;
}
export interface OrdersPaused {
  title: string;
  text: string;
  resumeAt: string | null;
}

const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const ended = (iso: string, now: Date) => !!iso && new Date(iso).getTime() <= now.getTime();

function when(iso: string, now: Date, timeZone: string) {
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(d);
  const at = new Date(iso);
  const time = new Intl.DateTimeFormat("en-IN", { timeZone, hour: "numeric", minute: "2-digit", hour12: true }).format(at);
  return day(at) === day(now) ? `at ${time} today` : `on ${new Intl.DateTimeFormat("en-IN", { timeZone, day: "numeric", month: "short" }).format(at)} at ${time}`;
}

/** What applies right now, with the text customers see. Pure, so the timing rules are easy to test. */
export function resolveOperations(s: OperationsSettings, now = new Date(), timeZone = "Asia/Kolkata"): { surge: Surge | null; paused: OrdersPaused | null } {
  const { surge, orders } = s;
  const surgeOn = surge.enabled && surge.fee > 0 && !ended(surge.until, now);
  const pausedOn = orders.paused && !ended(orders.resumeAt, now);
  return {
    surge: surgeOn
      ? {
          fee: surge.fee,
          avoidAbove: surge.avoidAbove,
          title: surge.title || (surge.avoidAbove > 0 ? `Order for ${rupees(surge.avoidAbove)} or more to avoid the surge charge` : `A surge charge of ${rupees(surge.fee)} applies right now`),
          text: surge.text || (surge.avoidAbove > 0 ? `${rupees(surge.fee)} surge charge applies due to high demand` : "Due to high demand"),
        }
      : null,
    paused: pausedOn
      ? {
          title: orders.title || "We are not accepting orders right now",
          text: orders.text || (orders.resumeAt ? `Ordering opens again ${when(orders.resumeAt, now, timeZone)}. Your cart will be saved.` : "Please check back soon. Your cart will be saved."),
          resumeAt: orders.resumeAt || null,
        }
      : null,
  };
}

export async function currentOperations() {
  const [s, service] = await Promise.all([getSetting("operations"), getSetting("service")]);
  return resolveOperations(s, new Date(), service.timeZone);
}
