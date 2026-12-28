import { pushPublicKey } from "@medical/core";
import { VendorDashboard } from "./dashboard";

export default function Page() {
  return <VendorDashboard pushKey={pushPublicKey()} />;
}
