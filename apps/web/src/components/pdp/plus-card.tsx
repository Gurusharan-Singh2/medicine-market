import { AddPill } from "@/components/client/add-to-cart";
import { ProductThumb } from "@/components/shop/product-card";
import { inr } from "@/lib/utils";
import type { ProductCard as P } from "@medical/core";
import { FileText } from "lucide-react";
import Link from "next/link";

/** Rupees with small superscript paise (₹30⁵⁰), like a shelf price tag. */
export function PriceTag({ value, big }: { value: string; big?: boolean }) {
  const [r, p] = Number(value).toFixed(2).split(".");
  return (
    <span className={big ? "text-2xl font-extrabold" : "text-lg font-bold"}>
      ₹{Number(r).toLocaleString("en-IN")}
      {p !== "00" && <sup className="ml-0.5 text-[0.55em] font-bold">{p}</sup>}
    </span>
  );
}

/** "Often bought with" card: image with a floating + Add pill, bought-recently chip, price and name. */
export function PlusCard({ p, bought }: { p: P; bought?: string | null }) {
  const sale = p.price && Number(p.price) < Number(p.mrp);
  return (
    <article className="w-[160px] shrink-0 snap-start sm:w-[196px]">
      <Link href={`/medicine/${p.slug}`} className="group block">
        <div className="relative">
          <ProductThumb name={p.name} form={p.form} imageUrl={p.imageUrl} className="h-40 sm:h-48" />
          <div className="absolute right-2 top-2">
            <AddPill productId={p.id} disabled={!p.available} />
          </div>
          {p.rxRequired && <span className="absolute left-2 top-2 flex items-center gap-0.5 rounded bg-warn-bg px-1.5 py-0.5 text-[10px] font-bold text-warn"><FileText className="size-3" /> Rx</span>}
          {bought && <span className="absolute bottom-2 right-2 rounded bg-white/95 px-1.5 py-0.5 text-[11px] font-medium text-ink-2 shadow-sm">{bought} bought in 24 hrs</span>}
        </div>
        <div className="mt-2 flex flex-wrap items-baseline gap-1.5">
          {p.price ? (
            <>
              <span className={sale ? "rounded bg-[#ffe14d] px-1" : ""}><PriceTag value={p.price} /></span>
              {sale && <span className="text-sm text-danger line-through">{inr(p.mrp)}</span>}
            </>
          ) : (
            <span className="text-sm text-ink-3">MRP {inr(p.mrp)}</span>
          )}
        </div>
        <h3 className="mt-0.5 line-clamp-2 text-[15px] leading-snug group-hover:underline">{p.name}</h3>
        <p className="text-sm text-ink-3">{p.packSize}</p>
        {!p.available && <p className="text-xs font-medium text-danger">Not available nearby</p>}
      </Link>
    </article>
  );
}
