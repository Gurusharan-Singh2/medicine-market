/**
 * Money helpers. All amounts are handled as integer paise internally to avoid floating point errors,
 * and stored as DECIMAL(12,2) strings in MySQL.
 */
export type Paise = number;

export function toPaise(v: string | number | null | undefined): Paise {
  if (v === null || v === undefined || v === "") return 0;
  const s = typeof v === "number" ? v.toFixed(2) : String(v).trim();
  const neg = s.startsWith("-");
  const [whole = "0", frac = ""] = s.replace("-", "").split(".");
  const p = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  if (!Number.isFinite(p)) throw new Error(`Invalid money value: ${v}`);
  return neg ? -p : p;
}

export function fromPaise(p: Paise): string {
  const neg = p < 0;
  const abs = Math.abs(Math.round(p));
  return `${neg ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function pct(amount: Paise, percent: number | string): Paise {
  return Math.round((amount * Number(percent)) / 100);
}

export function formatINR(v: string | number | Paise, isPaise = false): string {
  const rupees = isPaise ? Number(v) / 100 : Number(v);
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: rupees % 1 === 0 ? 0 : 2 }).format(rupees);
}

/** GST included in a tax-inclusive price (Indian MRP/selling prices are inclusive of GST). */
export function includedGst(grossPaise: Paise, gstPct: number | string): Paise {
  const r = Number(gstPct);
  return Math.round(grossPaise - grossPaise / (1 + r / 100));
}
