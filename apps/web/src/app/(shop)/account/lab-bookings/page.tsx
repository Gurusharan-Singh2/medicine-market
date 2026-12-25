import { InfiniteList } from "@/components/client/infinite-list";
import { Card, EmptyState, LinkButton } from "@/components/ui";
import { loadLabBookings } from "@/lib/lists/account";
import { requireUser } from "@/lib/session";
import { FlaskConical } from "lucide-react";

export default async function LabBookings({ searchParams }: { searchParams: Promise<{ booked?: string }> }) {
  const u = await requireUser({ next: "/account/lab-bookings" });
  const { booked } = await searchParams;
  const first = await loadLabBookings(0);
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold md:text-2xl">Lab test bookings</h1>
      {booked && <Card className="border-brand-200 bg-brand-50 p-3 text-sm text-brand-700">Booking {booked} confirmed.</Card>}
      {!first.items.length && <EmptyState icon={<FlaskConical className="size-6" />} title="No lab bookings yet" action={<LinkButton href="/lab-tests">Book a test</LinkButton>} />}
      <InfiniteList id={`labs-${u.id}`} first={first} load={loadLabBookings} className="space-y-3" placeholder="row" />
    </div>
  );
}
