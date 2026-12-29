import { getLocation, servingVendorIds } from "@/lib/location";
import { cached, listProducts } from "@medical/core";
import { cache } from "react";

const IDEAS = ["Paracetamol", "Vitamin D3", "Thermometer", "Cough syrup", "Fever", "Sunscreen", "Glucometer", "ORS", "Pain relief", "Diapers", "Condoms", "Face wash"];

/** Search ideas for the search box and the search page: only those with something on sale at the customer's place. */
export const trendingSearches = cache(async (): Promise<string[]> => {
  const vendorIds = await servingVendorIds(await getLocation());
  return cached(`trending:${vendorIds?.join(",") ?? "all"}`, 600, async () => {
    const found = await Promise.all(
      IDEAS.map((q) =>
        listProducts({ q, vendorIds, pageSize: 6 })
          // While every pharmacy is closed nothing is available: then it is enough that the shop sells it.
          .then((r) => (vendorIds?.length ? r.items.some((p) => p.available) : r.total > 0))
          .catch(() => false),
      ),
    );
    return IDEAS.filter((_, i) => found[i]).slice(0, 8);
  });
});
