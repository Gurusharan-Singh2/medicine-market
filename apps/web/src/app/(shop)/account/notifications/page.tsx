import { InfiniteList } from "@/components/client/infinite-list";
import { EmptyState } from "@/components/ui";
import { loadNotifications } from "@/lib/lists/account";
import { requireUser } from "@/lib/session";
import { Bell } from "lucide-react";

export default async function Notifications() {
  const u = await requireUser({ next: "/account/notifications" });
  const first = await loadNotifications(0);
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold md:text-2xl">Notifications</h1>
      {!first.items.length && <EmptyState icon={<Bell className="size-6" />} title="No notifications" />}
      <InfiniteList id={`notifications-${u.id}`} first={first} load={loadNotifications} className="space-y-3" placeholder="row" />
    </div>
  );
}
