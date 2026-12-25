import { route } from "@/lib/api";
import { getLocation, servingVendorIds } from "@/lib/location";
import { listProducts } from "@medical/core";

export const GET = route({}, async ({ req }) => {
  const sp = new URL(req.url).searchParams;
  const vendorIds = await servingVendorIds(await getLocation());
  const ids = sp.get("ids")?.split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 50);
  return listProducts({
    ids,
    q: sp.get("q") ?? undefined,
    category: sp.get("category") ?? undefined,
    brand: sp.get("brand") ?? undefined,
    rx: (sp.get("rx") as "rx" | "otc" | null) ?? undefined,
    sort: (sp.get("sort") as "popular") ?? undefined,
    page: Number(sp.get("page") ?? 1),
    pageSize: Number(sp.get("pageSize") ?? (ids ? 50 : 24)),
    vendorIds,
  });
});
