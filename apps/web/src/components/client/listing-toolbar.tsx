"use client";
import { cn } from "@/lib/utils";
import { ArrowDownWideNarrow, ArrowUpDown, ArrowUpNarrowWide, BadgePercent, Check, ChevronDown, Flame, IndianRupee, Search, ShieldCheck, Tag, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Sheet } from "./sheet";

const SORTS = [
  { v: "popular", label: "Popular", hint: "Most ordered first", icon: Flame },
  { v: "discount", label: "Best discount", hint: "Biggest savings first", icon: BadgePercent },
  { v: "price_asc", label: "Price: low to high", hint: "Cheapest first", icon: ArrowUpNarrowWide },
  { v: "price_desc", label: "Price: high to low", hint: "Most expensive first", icon: ArrowDownWideNarrow },
] as const;

interface Brand { slug: string; name: string; count: number }
type Panel = "sort" | "brand";

/** Sort, brand and quick filters above a product list. The choices live in the address, so that they can be shared. */
export function ListingToolbar({ base, params, brands, stickyTop }: { base: string; params: Record<string, string>; brands: Brand[]; stickyTop: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [panel, setPanel] = useState<{ kind: Panel; popover: { left: number } | null } | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const close = useCallback(() => setPanel(null), []);

  const chosen = (params.brand ?? "").split(",").filter(Boolean);
  const sort = SORTS.find((s) => s.v === params.sort) ?? SORTS[0];
  const active = !!params.sort && sort.v !== "popular";
  const any = active || chosen.length > 0 || !!params.rx || !!params.max || !!params.min;

  function go(patch: Record<string, string | undefined>) {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, ...patch, page: undefined })) if (v) u.set(k, v);
    setPanel(null);
    if (u.toString() === new URLSearchParams(params).toString()) return;
    window.dispatchEvent(new Event("nav-start"));
    start(() => router.push(u.size ? `${base}?${u}` : base));
  }

  function open(kind: Panel, e: React.MouseEvent<HTMLButtonElement>) {
    if (panel?.kind === kind) return close();
    opener.current = e.currentTarget;
    const wide = window.matchMedia("(min-width: 768px)").matches;
    const box = bar.current!.getBoundingClientRect();
    const width = kind === "brand" ? 460 : 280;
    const left = Math.max(0, Math.min(e.currentTarget.getBoundingClientRect().left - box.left, box.width - width));
    setPanel({ kind, popover: wide ? { left } : null });
  }

  // The popover (desktop) closes on Escape and on a click outside; the sheet (phones) does this itself.
  const popover = panel?.popover;
  useEffect(() => {
    if (!popover) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      opener.current?.focus();
    };
    const down = (e: PointerEvent) => !bar.current?.contains(e.target as Node) && close();
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", down);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", down);
    };
  }, [popover, close]);

  const pill = (on: boolean) => cn("flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold shadow-[0_1px_2px_rgb(16_40_28/0.06)] transition active:scale-[0.97]", on ? "border-brand-600 bg-brand-50 text-brand-700" : "border-line bg-white text-ink hover:border-brand-500");
  const content = panel?.kind === "sort" ? <SortList value={sort.v} onPick={(v) => go({ sort: v === "popular" ? undefined : v })} /> : panel ? <BrandPicker brands={brands} chosen={chosen} onApply={(b) => go({ brand: b.join(",") || undefined })} /> : null;
  const names = chosen.map((s) => brands.find((b) => b.slug === s)?.name ?? s);

  return (
    <div ref={bar} className={cn("sticky z-20 mb-2", stickyTop)} aria-busy={pending}>
      <div className={cn("no-scrollbar flex gap-2 overflow-x-auto bg-bg-2/95 py-2 transition-opacity", pending && "opacity-60")}>
        <button type="button" onClick={(e) => open("sort", e)} aria-haspopup="dialog" aria-expanded={panel?.kind === "sort"} className={pill(active || panel?.kind === "sort")}>
          <ArrowUpDown className="size-4" aria-hidden /> <span className="font-medium opacity-70">Sort:</span> {sort.label}
          <ChevronDown className={cn("size-4 transition-transform", panel?.kind === "sort" && "rotate-180")} aria-hidden />
        </button>
        {(brands.length > 1 || chosen.length > 0) && (
          <button type="button" onClick={(e) => open("brand", e)} aria-haspopup="dialog" aria-expanded={panel?.kind === "brand"} className={pill(chosen.length > 0 || panel?.kind === "brand")}>
            <Tag className="size-4" aria-hidden /> Brand
            {chosen.length > 0 && <span className="grid size-5 place-items-center rounded-full bg-brand-600 text-[11px] text-white">{chosen.length}</span>}
            <ChevronDown className={cn("size-4 transition-transform", panel?.kind === "brand" && "rotate-180")} aria-hidden />
          </button>
        )}
        <span className="my-1.5 w-px shrink-0 bg-line" aria-hidden />
        <button type="button" aria-pressed={params.rx === "otc"} onClick={() => go({ rx: params.rx === "otc" ? undefined : "otc" })} className={pill(params.rx === "otc")}>
          <ShieldCheck className="size-4" aria-hidden /> No prescription {params.rx === "otc" && <X className="size-3.5" aria-hidden />}
        </button>
        <button type="button" aria-pressed={params.max === "200"} onClick={() => go({ max: params.max === "200" ? undefined : "200" })} className={pill(params.max === "200")}>
          <IndianRupee className="size-4" aria-hidden /> Under ₹200 {params.max === "200" && <X className="size-3.5" aria-hidden />}
        </button>
        {chosen.map((slug, i) => (
          <button key={slug} type="button" onClick={() => go({ brand: chosen.filter((c) => c !== slug).join(",") || undefined })} aria-label={`Remove brand ${names[i]}`} className={pill(true)}>
            {names[i]} <X className="size-3.5" aria-hidden />
          </button>
        ))}
        {any && <button type="button" onClick={() => go({ sort: undefined, brand: undefined, rx: undefined, max: undefined, min: undefined })} className="shrink-0 whitespace-nowrap px-2 text-[13px] font-semibold text-danger hover:underline">Clear all</button>}
      </div>
      {popover ? (
        <div role="dialog" aria-label={panel!.kind === "sort" ? "Sort by" : "Filter by brand"} style={{ left: popover.left }} className={cn("popover-enter absolute top-full rounded-2xl border border-line bg-white p-3 shadow-[0_16px_40px_rgb(16_40_28/0.18)]", panel!.kind === "brand" ? "w-[460px]" : "w-[280px]")}>
          {content}
        </div>
      ) : (
        <Sheet open={!!panel} onClose={close} title={panel?.kind === "sort" ? "Sort by" : "Filter by brand"}>{content}</Sheet>
      )}
    </div>
  );
}

function SortList({ value, onPick }: { value: string; onPick: (v: string) => void }) {
  return (
    <ul className="space-y-1">
      {SORTS.map((s) => {
        const on = s.v === value;
        return (
          <li key={s.v}>
            <button type="button" aria-pressed={on} onClick={() => onPick(s.v)} className={cn("flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors", on ? "bg-brand-50" : "hover:bg-bg-2")}>
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", on ? "bg-brand-600 text-white" : "bg-bg-2 text-ink-2")}><s.icon className="size-[18px]" aria-hidden /></span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-sm font-semibold">{s.label}</span>
                <span className="block text-xs text-ink-3">{s.hint}</span>
              </span>
              {on && <Check className="size-5 text-brand-600" aria-hidden />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const TINTS = ["#dff3e7", "#e3edfd", "#fdebd8", "#f6e4f4", "#fdf3cc", "#dcf3f4"];

function BrandPicker({ brands, chosen, onApply }: { brands: Brand[]; chosen: string[]; onApply: (slugs: string[]) => void }) {
  const [picked, setPicked] = useState(chosen);
  const [q, setQ] = useState("");
  const words = q.trim().toLowerCase();
  const list = brands.filter((b) => b.name.toLowerCase().includes(words));
  const toggle = (slug: string) => setPicked((p) => (p.includes(slug) ? p.filter((x) => x !== slug) : [...p, slug]));
  return (
    <div>
      <label className="flex h-11 items-center gap-2 rounded-xl bg-bg-2 px-3 focus-within:ring-2 focus-within:ring-brand-500">
        <Search className="size-4 shrink-0 text-ink-3" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${brands.length} brands`} aria-label="Search brands" className="min-w-0 flex-1 bg-transparent text-base outline-none md:text-sm" />
        {q && <button type="button" onClick={() => setQ("")} aria-label="Clear search"><X className="size-4 text-ink-3" /></button>}
      </label>
      <ul className="mt-2 grid max-h-[46vh] grid-cols-2 content-start gap-2 overflow-y-auto py-1 md:max-h-[320px]">
        {list.map((b) => {
          const on = picked.includes(b.slug);
          return (
            <li key={b.slug} className="min-w-0">
              <button type="button" aria-pressed={on} onClick={() => toggle(b.slug)} className={cn("flex w-full items-center gap-2 rounded-xl border p-2 text-left transition-colors", on ? "border-brand-600 bg-brand-50" : "border-line hover:border-brand-500")}>
                <span className="grid size-8 shrink-0 place-items-center rounded-full text-sm font-extrabold text-ink" style={{ background: on ? "var(--brand-600)" : TINTS[b.name.charCodeAt(0) % TINTS.length] }}>
                  {on ? <Check className="size-4 text-white" aria-hidden /> : b.name[0]?.toUpperCase()}
                </span>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-[13px] font-semibold">{b.name}</span>
                  <span className="block text-[11px] text-ink-3">{b.count} product{b.count === 1 ? "" : "s"}</span>
                </span>
              </button>
            </li>
          );
        })}
        {!list.length && <li className="col-span-2 py-8 text-center text-sm text-ink-3">No brand called &ldquo;{q.trim()}&rdquo;</li>}
      </ul>
      <div className="sticky bottom-0 mt-2 flex gap-2 bg-white pt-2">
        <button type="button" disabled={!picked.length} onClick={() => setPicked([])} className="h-11 flex-1 rounded-xl border border-line text-sm font-semibold disabled:opacity-40">Clear</button>
        <button type="button" onClick={() => onApply(picked)} className="h-11 flex-[2] rounded-xl bg-brand-600 text-sm font-bold text-white hover:bg-brand-700">{picked.length ? `Show products of ${picked.length} brand${picked.length > 1 ? "s" : ""}` : "Show all brands"}</button>
      </div>
    </div>
  );
}
