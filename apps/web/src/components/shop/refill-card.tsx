import { RefillOrderButton } from "@/components/client/refill-order-button";
import { currentUser } from "@/lib/api";
import { customerRefills, describeError, isCurrent, logger } from "@medical/core";
import { CalendarClock } from "lucide-react";
import Link from "next/link";

/** Home page: items about to finish, or an offer of reminders to a customer who orders something regularly. */
export async function RefillCard() {
  const user = await currentUser();
  if (user?.role !== "customer") return null;
  const items = await customerRefills(user.id).catch((e) => {
    logger.warn({ err: describeError(e) }, "refill card not available");
    return [];
  });
  const due = items.filter((r) => r.active && r.daysLeft <= 5 && r.daysLeft >= -7);
  const offer = !items.some((r) => r.active) && items.some(isCurrent);
  if (!due.length && !offer) return null;
  return (
    <section aria-label="Refill reminder" className="flex items-center gap-3 rounded-2xl border border-[#f0dca6] bg-[#fff8e6] p-3 sm:p-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-[#8a5a00]"><CalendarClock className="size-6" aria-hidden /></span>
      <Link href="/account/refills" className="min-w-0 flex-1">
        <span className="block font-bold leading-tight">{due.length ? "Time to refill" : "Never run out"}</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-ink-2">{due.length ? `${due.length} of your regular items may finish soon` : "Get a reminder before your regular items finish"}</span>
      </Link>
      {due.length ? <RefillOrderButton productIds={due.map((r) => r.productId)} /> : <Link href="/account/refills" className="shrink-0 rounded-[10px] bg-ink px-3.5 py-2 text-sm font-semibold text-white">Set up</Link>}
    </section>
  );
}
