"use client";
import { useEffect, useState } from "react";
import type { ProductCard as P } from "@medical/core";
import { api } from "@/components/client/fetcher";
import { AddToCart } from "@/components/client/add-to-cart";
import Link from "next/link";
import { inr } from "@/lib/utils";

const KEY = "mh_recent";

export function TrackRecentlyViewed({ id }: { id: number }) {
  useEffect(() => {
    try {
      const ids = (JSON.parse(localStorage.getItem(KEY) ?? "[]") as number[]).filter((x) => x !== id);
      localStorage.setItem(KEY, JSON.stringify([id, ...ids].slice(0, 12)));
    } catch {
      /* storage unavailable */
    }
  }, [id]);
  return null;
}

/** Only product ids are kept in localStorage — never anything health-sensitive. */
export function RecentlyViewed() {
  const [items, setItems] = useState<P[]>([]);
  useEffect(() => {
    let ids: number[] = [];
    try {
      ids = JSON.parse(localStorage.getItem(KEY) ?? "[]") as number[];
    } catch {
      /* ignore */
    }
    if (!ids.length) return;
    void api<{ items: P[] }>(`/api/v1/products?ids=${ids.join(",")}`).then((r) => setItems(ids.map((i) => r.items.find((p) => p.id === i)).filter(Boolean) as P[]));
  }, []);
  if (!items.length) return null;
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-[17px] font-bold">Recently viewed</h2>
      <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4">
        {items.map((p) => (
          <div key={p.id} className="flex w-60 shrink-0 items-center gap-3 rounded-card border border-line bg-white p-2.5">
            <Link href={`/medicine/${p.slug}`} className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{p.name}</div>
              <div className="text-xs text-ink-3">{p.price ? inr(p.price) : `MRP ${inr(p.mrp)}`}</div>
            </Link>
            <AddToCart productId={p.id} disabled={!p.available} />
          </div>
        ))}
      </div>
    </section>
  );
}
