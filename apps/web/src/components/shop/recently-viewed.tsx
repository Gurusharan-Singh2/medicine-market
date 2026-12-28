"use client";
import { useEffect, useState } from "react";
import type { ProductCard as P } from "@medical/core";
import { api } from "@/components/client/fetcher";
import { SectionTitle } from "@/components/ui";
import { ProductRail } from "./product-card";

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
export function RecentlyViewed({ eta, place }: { eta?: string; place?: string }) {
  const [items, setItems] = useState<P[]>([]);
  useEffect(() => {
    let ids: number[] = [];
    try {
      ids = JSON.parse(localStorage.getItem(KEY) ?? "[]") as number[];
    } catch {
      /* ignore */
    }
    if (!ids.length) return;
    void api<{ items: P[] }>(`/api/v1/products?ids=${ids.join(",")}`).then((r) => setItems(ids.map((i) => r.items.find((p) => p.id === i)).filter(Boolean) as P[])).catch(() => {});
  }, [place]); // prices and stock depend on the delivery place
  if (!items.length) return null;
  return (
    <section>
      <SectionTitle title="Recently viewed" />
      <ProductRail items={items} eta={eta} />
    </section>
  );
}
