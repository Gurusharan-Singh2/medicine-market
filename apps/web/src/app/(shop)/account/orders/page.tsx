import { InfiniteList } from "@/components/client/infinite-list";
import { EmptyState, LinkButton } from "@/components/ui";
import { loadOrders } from "@/lib/lists/account";
import { requireUser } from "@/lib/session";
import { Package } from "lucide-react";

export const metadata = { title: "My orders" };

export default async function Orders() {
  const u = await requireUser({ next: "/account/orders" });
  const first = await loadOrders(0);
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold md:text-2xl">My orders</h1>
      {!first.items.length && <EmptyState icon={<Package className="size-6" />} title="No orders yet" body="Your medicine orders will appear here." action={<LinkButton href="/medicines">Start shopping</LinkButton>} />}
      <InfiniteList id={`orders-${u.id}`} first={first} load={loadOrders} className="space-y-3" placeholder="row" />
    </div>
  );
}
