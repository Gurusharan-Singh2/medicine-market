import { requireUser } from "@/lib/session";
import { Fleet } from "./fleet";
export default async function Page() {
  await requireUser({ roles: ["admin", "support"], permission: "orders.view_all" });
  return <Fleet />;
}
