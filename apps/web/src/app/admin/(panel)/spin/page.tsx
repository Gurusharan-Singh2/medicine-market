import { requireUser } from "@/lib/session";
import { inr } from "@/lib/utils";
import { getSetting, spinStats } from "@medical/core";
import { SpinForm } from "./form";

export default async function Spin() {
  await requireUser({ roles: ["admin"], permission: "coupons.manage" });
  const [settings, checkout, stats] = await Promise.all([getSetting("spin"), getSetting("checkout"), spinStats()]);
  return (
    <div className="max-w-5xl space-y-4">
      <div>
        <h1 className="text-xl font-bold">Spin the wheel</h1>
        <p className="mt-1 max-w-2xl text-sm text-ink-3">After an order the customer can spin once, and every spin wins. A gift belongs to one customer, works once, and starts when that order is delivered.</p>
      </div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {([["Spins this month", stats.spins], ["Gifts used", stats.used], ["Discount given", inr(stats.given)], ["Budget taken", `${inr(stats.cost)} of ${inr(settings.monthlyBudget)}`]] as const).map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-line bg-white p-4"><dt className="text-xs text-ink-3">{k}</dt><dd className="mt-1 text-lg font-bold">{v}</dd></div>
        ))}
      </dl>
      <SpinForm settings={settings} maxDeliveryFee={checkout.deliveryFee.maxFee} />
    </div>
  );
}
