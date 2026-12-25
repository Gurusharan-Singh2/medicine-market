import { RefillOrderButton } from "@/components/client/refill-order-button";
import { EmptyState, LinkButton } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { channelStatus, customerRefills, isCurrent, pushPublicKey, refillPreferencesOf } from "@medical/core";
import { db, users } from "@medical/database";
import { eq } from "drizzle-orm";
import { CalendarClock } from "lucide-react";
import { Channels, RefillItem } from "./refills";

export const metadata = { title: "Refill reminders" };

export default async function Refills() {
  const u = await requireUser({ next: "/account/refills" });
  const [items, { discountPct, ...channels }, [me]] = await Promise.all([customerRefills(u.id), refillPreferencesOf(u.id), db.select({ phone: users.phone, email: users.email }).from(users).where(eq(users.id, u.id)).limit(1)]);
  const on = items.filter((r) => r.active);
  const due = on.filter((r) => r.daysLeft <= 5);
  const groups = [
    { title: "Reminders on", items: on },
    { title: "You order these regularly", items: items.filter((r) => !r.active && isCurrent(r)) },
    { title: "Other items you ordered", items: items.filter((r) => !r.active && !isCurrent(r)).slice(0, 10) },
  ].filter((g) => g.items.length);
  // On a developer's computer every channel shows, and messages are printed in the terminal instead of sent.
  const ready = channelStatus();
  const available = process.env.NODE_ENV === "production" ? ready : { ...ready, sms: true, email: true, whatsapp: true };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold md:text-2xl">Refill reminders</h1>
          <p className="mt-1 max-w-xl text-sm text-ink-3">We work out from your past orders when an item will finish, and remind you before that. Nothing is ordered or charged until you order it.</p>
        </div>
        {due.length > 1 && <RefillOrderButton size="md" productIds={due.map((r) => r.productId)} label={`Order all ${due.length} again`} />}
      </div>
      {!items.length && <EmptyState icon={<CalendarClock className="size-6" />} title="Nothing to remind you about yet" body="Items appear here after your first medicine order." action={<LinkButton href="/medicines">Start shopping</LinkButton>} />}
      {groups.map((g) => (
        <section key={g.title}>
          <h2 className="mb-2 font-bold">{g.title}</h2>
          <div className="grid gap-3 xl:grid-cols-2">{g.items.map((r) => <RefillItem key={`${r.productId}-${r.active}`} r={r} discountPct={discountPct} />)}</div>
        </section>
      ))}
      {items.length > 0 && <Channels initial={channels} publicKey={pushPublicKey()} available={available} phone={me?.phone ?? null} email={me?.email ?? null} />}
    </div>
  );
}
