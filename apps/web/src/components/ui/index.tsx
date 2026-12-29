import { cn } from "@/lib/utils";
import Link from "next/link";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { forwardRef } from "react";

type Variant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "teal";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-brand-500 text-white hover:bg-brand-600 active:bg-brand-700 shadow-sm",
  teal: "bg-teal-500 text-white hover:bg-teal-600",
  secondary: "bg-brand-50 text-brand-700 hover:bg-brand-100",
  outline: "border border-line bg-white text-ink hover:bg-bg-2",
  ghost: "text-ink-2 hover:bg-bg-2",
  danger: "bg-danger text-white hover:opacity-90",
};
const sizes: Record<Size, string> = { sm: "h-8 px-3 text-sm", md: "h-10 px-4 text-sm", lg: "h-12 px-5 text-base" };

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
  return cn("inline-flex items-center justify-center gap-2 rounded-[10px] font-semibold transition-colors disabled:opacity-50 disabled:pointer-events-none select-none", variants[variant], sizes[size], extra);
}

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean }>(function Button(
  { variant = "primary", size = "md", loading, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button ref={ref} className={buttonClass(variant, size, className)} disabled={disabled || loading} {...rest}>
      {loading && <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
      {children}
    </button>
  );
});

export function LinkButton({ href, variant = "primary", size = "md", className, children }: { href: string; variant?: Variant; size?: Size; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)}>
      {children}
    </Link>
  );
}

export function Card({ id, className, children, as: As = "div" }: { id?: string; className?: string; children: ReactNode; as?: "div" | "section" | "article" }) {
  return <As id={id} className={cn("rounded-card border border-line bg-white shadow-card", className)}>{children}</As>;
}

const tones = {
  green: "bg-brand-50 text-brand-700",
  teal: "bg-teal-50 text-teal-600",
  amber: "bg-warn-bg text-warn",
  red: "bg-danger-bg text-danger",
  blue: "bg-info-bg text-info",
  gray: "bg-bg-2 text-ink-2",
};
export type Tone = keyof typeof tones;
export function Badge({ tone = "gray", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap", tones[tone], className)}>{children}</span>;
}

export function statusTone(s: string): Tone {
  if (["delivered", "approved", "paid", "verified", "published", "completed", "report_ready", "confirmed", "accepted", "cod_collected", "processed", "resolved"].includes(s)) return "green";
  if (["cancelled", "rejected", "failed", "delivery_failed", "suspended", "expired", "refunded"].includes(s)) return "red";
  if (["pending", "pending_payment", "rx_review", "awaiting_vendor", "needs_clarity", "in_review", "requested", "draft", "open", "cod_pending", "offered"].includes(s)) return "amber";
  return "blue";
}

const field = "w-full rounded-[10px] border border-line bg-white px-3 text-sm text-ink placeholder:text-ink-3 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:bg-bg-2";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cn(field, "h-11", className)} {...rest} />;
});
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...rest }, ref) {
  return (
    <select ref={ref} className={cn(field, "h-11", className)} {...rest}>
      {children}
    </select>
  );
});
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cn(field, "min-h-24 py-2", className)} {...rest} />;
});

export function Field({ label, error, hint, children, className }: { label: string; error?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block space-y-1", className)}>
      <span className="text-[13px] font-medium text-ink-2">{label}</span>
      {children}
      {error ? <span className="block text-xs text-danger">{error}</span> : hint ? <span className="block text-xs text-ink-3">{hint}</span> : null}
    </label>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} aria-hidden />;
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      {icon && <div className="mb-1 grid size-14 place-items-center rounded-full bg-brand-50 text-brand-600">{icon}</div>}
      <h3 className="text-base font-semibold">{title}</h3>
      {body && <p className="max-w-sm text-sm text-ink-3">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function SectionTitle({ title, href, cta = "See all", sub }: { title: string; href?: string; cta?: string; sub?: string }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        <h2 className="text-[17px] font-bold tracking-tight sm:text-lg">{title}</h2>
        {sub && <p className="text-xs text-ink-3">{sub}</p>}
      </div>
      {href && (
        <Link href={href} className="shrink-0 whitespace-nowrap shrink-0 text-sm font-semibold text-brand-600 hover:underline">
          {cta}
        </Link>
      )}
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: string; tone?: Tone }) {
  return (
    <Card className="p-4">
      <div className="text-xs font-medium text-ink-3">{label}</div>
      <div className={cn("mt-1 text-xl font-bold", tone === "red" && "text-danger", tone === "amber" && "text-warn", tone === "green" && "text-brand-600")}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-ink-3">{hint}</div>}
    </Card>
  );
}

export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-white">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="bg-bg-2 text-xs uppercase tracking-wide text-ink-3">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2.5 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
      {empty && <div className="p-6 text-center text-sm text-ink-3">Nothing here yet.</div>}
    </div>
  );
}

/** Payments as rows (what, when, how much): readable on a phone, where a table would be cut off. */
export function MoneyList({ rows, empty }: { rows: { id: number | string; title: ReactNode; sub: ReactNode; amount: string; tone?: "in" | "out" }[]; empty: string }) {
  if (!rows.length) return <p className="py-3 text-sm text-ink-3">{empty}</p>;
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => <li key={r.id} className="flex items-center justify-between gap-4 py-3"><div className="min-w-0"><div className="truncate text-[15px] font-medium">{r.title}</div><div className="text-sm text-ink-3">{r.sub}</div></div><b className={cn("shrink-0 tabular-nums", r.tone === "in" && "text-brand-600", r.tone === "out" && "text-ink-2")}>{r.amount}</b></li>)}
    </ul>
  );
}

export function Td({ children, className }: { children: ReactNode; className?: string }) {
  return <td className={cn("px-3 py-2.5 align-top", className)}>{children}</td>;
}

export function DemoNotice({ children }: { children: ReactNode }) {
  return <div className="rounded-[10px] border border-warn/30 bg-warn-bg px-3 py-2 text-xs text-warn">{children}</div>;
}
