import { InfiniteList } from "@/components/client/infinite-list";
import { EmptyState, LinkButton } from "@/components/ui";
import { loadAppointments } from "@/lib/lists/account";
import { requireUser } from "@/lib/session";
import { Calendar } from "lucide-react";

export default async function Appointments() {
  const u = await requireUser({ next: "/account/appointments" });
  const first = await loadAppointments(0);
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold md:text-2xl">Doctor appointments</h1>
      {!first.items.length && <EmptyState icon={<Calendar className="size-6" />} title="No appointments yet" action={<LinkButton href="/doctors">Find a doctor</LinkButton>} />}
      <InfiniteList id={`appointments-${u.id}`} first={first} load={loadAppointments} className="space-y-3" placeholder="row" />
    </div>
  );
}
