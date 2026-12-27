import { InfiniteList, type Chunk } from "@/components/client/infinite-list";
import { EmptyState } from "@/components/ui";
import { Stethoscope } from "lucide-react";

/** Two cards beside each other on phones, one on very small ones. */
export const CARD_GRID = "grid gap-3 min-[350px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";

export function DoctorList({ id, first, load }: { id: string; first: Chunk; load: (cursor: number) => Promise<Chunk> }) {
  if (!first.items.length) return <EmptyState icon={<Stethoscope className="size-6" />} title="No doctors found" body="Try another specialty or area." />;
  return <InfiniteList key={id} id={id} first={first} load={load} className={CARD_GRID} />;
}
