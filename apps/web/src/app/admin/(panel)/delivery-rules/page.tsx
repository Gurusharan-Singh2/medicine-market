import { requireUser } from "@/lib/session";
import { getSetting, openwaReady } from "@medical/core";
import { DeliveryRules } from "./form";

export default async function DeliveryRulesPage() {
  await requireUser({ roles: ["admin"], permission: "settings.manage" });
  const [checkout, service, assignment] = await Promise.all([getSetting("checkout"), getSetting("service"), getSetting("assignment")]);
  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <h1 className="text-xl font-bold">Delivery rules</h1>
        <p className="mt-1 text-sm text-ink-3">What customers pay for delivery, how far you deliver, and how orders reach pharmacies and riders. Changes reach every page within about a minute. Orders already placed keep their price.</p>
      </div>
      <DeliveryRules initial={{ checkout, service, assignment }} whatsappReady={openwaReady()} />
    </div>
  );
}
