import { InfiniteList, type Chunk } from "@/components/client/infinite-list";
import { Badge, Card, EmptyState } from "@/components/ui";
import { inr } from "@/lib/utils";
import { BadgeCheck, MapPin, Stethoscope } from "lucide-react";
import Link from "next/link";
import type { searchDoctors } from "@medical/core";

export function DoctorListCard({ d }: { d: Awaited<ReturnType<typeof searchDoctors>>[number] }) {
  return (
    <Link href={`/doctor/${d.slug}`}>
      <Card className="flex h-full gap-3 p-4 hover:border-info">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-info-bg text-lg font-bold text-info">{d.name.replace("Dr. ", "").slice(0, 1)}</span>
        <div className="min-w-0 flex-1 text-sm">
          <div className="flex items-center gap-1 font-bold">{d.name} {d.verificationStatus === "verified" && <BadgeCheck className="size-4 text-info" aria-label="Verified" />}</div>
          <div className="text-ink-2">{d.specialization} · {d.experienceYears} yrs exp</div>
          <div className="text-xs text-ink-3">{d.qualifications}</div>
          <div className="mt-1 flex items-center gap-1 text-xs text-ink-3"><MapPin className="size-3" /> {d.clinicName}{d.distanceKm !== null ? ` · ${d.distanceKm} km` : ""}</div>
          <div className="mt-1 flex items-center justify-between"><b>{inr(d.fee)}</b>{d.isDemo && <Badge>Demo profile</Badge>}</div>
        </div>
      </Card>
    </Link>
  );
}

export function DoctorList({ id, first, load }: { id: string; first: Chunk; load: (cursor: number) => Promise<Chunk> }) {
  if (!first.items.length) return <EmptyState icon={<Stethoscope className="size-6" />} title="No doctors found" body="Try another specialty or area." />;
  return <InfiniteList key={id} id={id} first={first} load={load} className="grid gap-3 sm:grid-cols-2" />;
}
