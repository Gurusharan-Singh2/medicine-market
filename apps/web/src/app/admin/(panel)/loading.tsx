import { Skeleton } from "@/components/ui";
import { Loader2 } from "lucide-react";

/** Shown at once after a click in the menu, until the page has its data. */
export default function Loading() {
  return (
    <div className="space-y-4" role="status">
      <div className="flex items-center gap-2.5 text-sm font-semibold text-ink-2"><Loader2 className="size-5 animate-spin text-brand-600" aria-hidden /> Loading…</div>
      <Skeleton className="h-7 w-48" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}</div>
      {[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}
    </div>
  );
}
