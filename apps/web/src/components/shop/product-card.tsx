import { AddToCart } from "@/components/client/add-to-cart";
import { cn, inr } from "@/lib/utils";
import { FileText, Pill, Timer } from "lucide-react";
import Link from "next/link";
import type { ProductCard as P } from "@medical/core";

const FORM_TINT: Record<string, string> = { Tablet: "#eaf6ef", Capsule: "#eef0fb", Syrup: "#fff3e3", Device: "#e8f4fb", Cream: "#fdeff6", Gel: "#e6f7f8", Condom: "#fdeef6", "Test Kit": "#eef3fb" };

/** Photos from the catalogue import have a white border of about 10% on every side: enlarge them so that the product fills the card. */
const hasWhiteBorder = (url: string) => url.startsWith("/api/v1/product-images/");

export function ProductThumb({ name, form, imageUrl, className = "h-28" }: { name: string; form: string; imageUrl?: string | null; className?: string }) {
  if (imageUrl) {
    return (
      <div data-thumb className={`relative w-full overflow-hidden rounded-[10px] bg-white ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- dynamic B2/proxied product image */}
        <img src={imageUrl} alt={name} loading="lazy" className={cn("absolute inset-0 size-full object-contain transition-transform duration-300 ease-out", hasWhiteBorder(imageUrl) ? "scale-[1.12] group-hover:scale-[1.22]" : "p-1.5 group-hover:scale-110")} />
      </div>
    );
  }
  return (
    <div data-thumb className={`@container relative grid w-full place-items-center overflow-hidden rounded-[10px] ${className}`} style={{ background: FORM_TINT[form] ?? "#f1f5f3" }} aria-hidden>
      <Pill className="size-10 @max-[90px]:size-7 text-brand-600/70 transition-transform duration-300 ease-out group-hover:scale-125" />
      <span className="absolute bottom-1.5 left-2 right-2 truncate text-center text-[10px] font-semibold text-ink-3 @max-[90px]:hidden">{name.split(" ")[0]}</span>
    </div>
  );
}

/** Ribbon-style discount badge (notched bottom), top-left of the card. */
function OffBadge({ pct }: { pct: number }) {
  return (
    <span className="absolute left-2 top-0 z-10 flex flex-col items-center bg-[#2f6fe4] px-1.5 pb-2 pt-1 text-[10px] font-extrabold leading-[1.05] text-white" style={{ clipPath: "polygon(0 0,100% 0,100% 100%,50% 82%,0 100%)" }}>
      <span>{pct}%</span>
      <span>OFF</span>
    </span>
  );
}

export function EtaChip({ mins }: { mins?: string }) {
  if (!mins) return null;
  return (
    <span className="inline-flex w-fit items-center gap-1 whitespace-nowrap rounded bg-bg-2 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-ink-2">
      <Timer className="size-3" /> {mins} mins
    </span>
  );
}

export function ProductCard({ p, eta }: { p: P; eta?: string }) {
  return (
    <article className="group @container relative flex h-full flex-col rounded-card border border-line bg-white p-2.5 shadow-card transition-shadow hover:shadow-pop">
      {p.discountPct > 0 && <OffBadge pct={p.discountPct} />}
      <Link href={`/medicine/${p.slug}`} className="block">
        <div className="relative">
          <ProductThumb name={p.name} form={p.form} imageUrl={p.imageUrl} className="aspect-square" />
          {p.rxRequired && (
            <span className="absolute right-1 top-1 flex items-center gap-0.5 rounded bg-warn-bg px-1 py-0.5 text-[10px] font-bold text-warn" title="Prescription required">
              <FileText className="size-3" /> Rx
            </span>
          )}
        </div>
        <div className="mt-2 min-h-[18px]">{p.available && <EtaChip mins={eta} />}</div>
        <h3 className="mt-1 line-clamp-2 min-h-[2.35rem] overflow-hidden text-[13px] font-semibold leading-[1.175rem] sm:text-sm sm:leading-[1.225rem]">{p.name}</h3>
        <p className="mt-1 truncate text-xs text-ink-3">{p.packSize}</p>
      </Link>
      {/* On the narrowest cards a long price and the quantity buttons do not fit side by side: the buttons then go below. */}
      <div className="mt-auto flex flex-wrap items-start justify-between gap-1 pt-2">
        <div className="leading-tight">
          {p.price ? (
            <>
              <div className="text-sm font-bold">{inr(p.price)}</div>
              {Number(p.price) < Number(p.mrp) && <div className="text-[11px] text-danger line-through">{inr(p.mrp)}</div>}
            </>
          ) : (
            <div className="text-[11px] text-ink-3">MRP {inr(p.mrp)}</div>
          )}
        </div>
        <AddToCart productId={p.id} disabled={!p.available} className="ml-auto @max-[150px]:min-w-[60px] @max-[150px]:px-2" />
      </div>
    </article>
  );
}

export function ProductRail({ items, eta, itemClassName = "w-[152px] sm:w-[180px]" }: { items: P[]; eta?: string; itemClassName?: string }) {
  return (
    <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1">
      {items.map((p) => (
        <div key={p.id} className={cn("shrink-0 snap-start", itemClassName)}>
          <ProductCard p={p} eta={eta} />
        </div>
      ))}
    </div>
  );
}

export function ProductGrid({ items, eta, className = "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" }: { items: P[]; eta?: string; className?: string }) {
  return (
    <div className={`grid gap-3 ${className}`}>
      {items.map((p) => (
        <ProductCard key={p.id} p={p} eta={eta} />
      ))}
    </div>
  );
}
