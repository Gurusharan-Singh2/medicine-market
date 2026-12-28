import { pushPublicKey } from "@medical/core";
import { PartnerApp } from "./partner-app";

export default function Page() {
  return <PartnerApp pushKey={pushPublicKey()} />;
}
