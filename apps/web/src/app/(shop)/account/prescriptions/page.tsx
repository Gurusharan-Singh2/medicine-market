import { InfiniteList } from "@/components/client/infinite-list";
import { EmptyState, LinkButton } from "@/components/ui";
import { loadPrescriptions } from "@/lib/lists/account";
import { requireUser } from "@/lib/session";
import { FileText, Plus } from "lucide-react";

export const metadata = { title: "My prescriptions" };

export default async function Rx() {
  const u = await requireUser({ next: "/account/prescriptions" });
  const first = await loadPrescriptions(0);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold md:text-2xl">My prescriptions</h1>
        <LinkButton size="sm" href="/prescriptions/upload"><Plus className="size-4" /> Upload</LinkButton>
      </div>
      <p className="text-sm text-ink-3">Stored privately. Only you and the pharmacist verifying your order can view them.</p>
      {!first.items.length && <EmptyState icon={<FileText className="size-6" />} title="No prescriptions yet" body="Upload a prescription to order prescription medicines." action={<LinkButton href="/prescriptions/upload">Upload prescription</LinkButton>} />}
      <InfiniteList id={`rx-${u.id}`} first={first} load={loadPrescriptions} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" placeholder="card" />
    </div>
  );
}
