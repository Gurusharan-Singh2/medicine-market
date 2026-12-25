import { requireUser } from "@/lib/session";
import { getSetting, resolveOperations } from "@medical/core";
import { OperationsForm } from "./form";

export default async function Operations() {
  await requireUser({ roles: ["admin"], permission: "orders.manage" });
  const [operations, checkout, service] = await Promise.all([getSetting("operations"), getSetting("checkout"), getSetting("service")]);
  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <h1 className="text-xl font-bold">Surge & orders</h1>
        <p className="mt-1 text-sm text-ink-3">For busy times. Customers see changes when they open or refresh a page, and always before paying. Lab tests and doctor bookings are not affected.</p>
      </div>
      <OperationsForm initial={operations} live={resolveOperations(operations, new Date(), service.timeZone)} freeAbove={checkout.deliveryFee.freeAbove} />
    </div>
  );
}
