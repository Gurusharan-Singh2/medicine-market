import { pushPublicKey } from "@medical/core";
import { requireUser } from "@/lib/session";
import { CallList } from "./call-list";

export default async function Calls() {
  await requireUser({ roles: ["doctor"], next: "/doctor/calls" });
  return <CallList pushKey={pushPublicKey()} />;
}
