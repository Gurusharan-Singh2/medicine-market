import { InfiniteList } from "@/components/client/infinite-list";
import { EmptyState, LinkButton } from "@/components/ui";
import { loadWishlist } from "@/lib/lists/account";
import { listKey } from "@/lib/lists/key";
import { getLocation } from "@/lib/location";
import { requireUser } from "@/lib/session";
import { Heart } from "lucide-react";

export default async function Wishlist() {
  const u = await requireUser({ next: "/account/wishlist" });
  const [first, loc] = await Promise.all([loadWishlist(1), getLocation()]);
  const key = listKey(u.id, loc);
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold md:text-2xl">Wishlist</h1>
      {first.items.length ? <InfiniteList key={key} id={key} first={first} load={loadWishlist} placeholder="product" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4" /> : <EmptyState icon={<Heart className="size-6" />} title="Your wishlist is empty" body="Tap Add to wishlist on a product to find it here again." action={<LinkButton href="/medicines">Browse medicines</LinkButton>} />}
    </div>
  );
}
