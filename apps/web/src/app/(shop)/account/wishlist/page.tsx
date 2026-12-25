import { ProductGrid } from "@/components/shop/product-card";
import { EmptyState } from "@/components/ui";
import { getLocation, servingVendorIds } from "@/lib/location";
import { requireUser } from "@/lib/session";
import { listProducts } from "@medical/core";
import { db, wishlist } from "@medical/database";
import { eq } from "drizzle-orm";
import { Heart } from "lucide-react";

export default async function Wishlist() {
  const u = await requireUser({ next: "/account/wishlist" });
  const ids = (await db.select({ id: wishlist.productId }).from(wishlist).where(eq(wishlist.userId, u.id))).map((r) => r.id);
  const items = ids.length ? (await listProducts({ ids, pageSize: 48, vendorIds: await servingVendorIds(await getLocation()) })).items : [];
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold md:text-2xl">Wishlist</h1>
      {items.length ? <ProductGrid items={items} className="grid-cols-2 sm:grid-cols-3 xl:grid-cols-4" /> : <EmptyState icon={<Heart className="size-6" />} title="Your wishlist is empty" />}
    </div>
  );
}
