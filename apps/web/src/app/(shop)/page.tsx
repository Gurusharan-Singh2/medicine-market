import { InfiniteList } from "@/components/client/infinite-list";
import { SetLocationCard } from "@/components/client/set-location-card";
import { RefillCard } from "@/components/shop/refill-card";
import { ThemeSection } from "@/components/shop/theme-section";
import { loadHomeSections } from "@/lib/lists/home";
import { listKey } from "@/lib/lists/key";
import { getLocation, servingVendorIds } from "@/lib/location";
import { getActiveTheme } from "@/lib/storefront";
import { BRAND } from "@/lib/utils";
import { Suspense } from "react";

export default async function Home() {
  const loc = await getLocation();
  const [vendorIds, { theme }, first] = await Promise.all([servingVendorIds(loc), getActiveTheme(), loadHomeSections(0)]);
  const key = listKey(vendorIds);

  return (
    <div data-home className="space-y-7 max-md:space-y-5">
      {!loc && (
        <SetLocationCard />
      )}
      <Suspense fallback={null}><RefillCard /></Suspense>
      <InfiniteList key={key} id={key} first={theme ? { ...first, items: [{ id: "festival", node: <div data-sec="festival" className="md:hidden"><ThemeSection theme={theme} vendorIds={vendorIds} /></div> }, ...first.items] } : first} load={loadHomeSections} className="flex flex-col gap-8 max-md:gap-6" placeholder="section" placeholders={2} />
      <p className="text-center text-xs text-ink-3">{BRAND} is a temporary brand name. All businesses, people and products shown are fictional demo data.</p>
    </div>
  );
}
