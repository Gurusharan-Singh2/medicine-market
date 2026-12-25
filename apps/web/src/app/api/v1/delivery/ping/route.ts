import { route } from "@/lib/api";
import { partnerPing, rateLimit, tooMany } from "@medical/core";
import { latLng } from "@medical/validation";
export const POST = route({ roles: ["delivery"], body: latLng }, async ({ user, body }) => {
  if (!(await rateLimit(`ping:${user!.id}`, 30, 60))) throw tooMany();
  return partnerPing(user!.id, body);
});
