import { requireUser } from "@/lib/session";
import { channelStatus, getSetting, refillCustomers } from "@medical/core";
import { RefillAdmin } from "./form";

export default async function Refills({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser({ roles: ["admin"], permission: "coupons.manage" });
  const q = String((await searchParams).q ?? "").slice(0, 80);
  const [settings, customers] = await Promise.all([getSetting("refills"), refillCustomers(q)]);
  return (
    <div className="max-w-5xl space-y-4">
      <div>
        <h1 className="text-xl font-bold">Refill reminders</h1>
        <p className="mt-1 text-sm text-ink-3">Customers who switched on reminders are told before a regular item finishes, and can order again with one tap.</p>
      </div>
      <RefillAdmin settings={settings} channels={channelStatus()} customers={customers} q={q} />
    </div>
  );
}
