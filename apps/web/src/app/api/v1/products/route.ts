import { route } from "@/lib/api";
import { getLocation, servingVendorIds } from "@/lib/location";
import { listProducts } from "@medical/core";
import { NextResponse } from "next/server";

export const GET = route({ public: true }, async ({ req }) => {
  const sp = new URL(req.url).searchParams;
  const loc = await getLocation();
  const vendorIds = await servingVendorIds(loc);
  const ids = sp.get("ids")?.split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 50);
  const price = (k: string) => (sp.get(k) && Number(sp.get(k)) >= 0 ? Number(sp.get(k)) : undefined);
  const data = await listProducts({
    ids,
    q: sp.get("q") ?? undefined,
    category: sp.get("category") ?? undefined,
    brands: sp.get("brand")?.split(",").filter(Boolean).slice(0, 30),
    minPrice: price("min"),
    maxPrice: price("max"),
    rx: (sp.get("rx") as "rx" | "otc" | null) ?? undefined,
    sort: (sp.get("sort") as "popular") ?? undefined,
    page: Math.floor(Number(sp.get("page"))) || 1,
    pageSize: Number(sp.get("pageSize") ?? (ids ? 50 : 24)),
    vendorIds,
  });
  return NextResponse.json(data, {
    headers: {
      "Cache-Control": loc ? "private, no-store" : "public, s-maxage=60, stale-while-revalidate=300",
    },
  });
});
