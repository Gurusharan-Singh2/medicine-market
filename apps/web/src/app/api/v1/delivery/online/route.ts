import { route } from "@/lib/api";
import { partnerSetOnline } from "@medical/core";
import { onlineSchema } from "@medical/validation";
export const POST = route({ roles: ["delivery"], body: onlineSchema }, async ({ user, body }) => {
  await partnerSetOnline(user!.id, body.online, body.lat !== undefined && body.lng !== undefined ? { lat: body.lat, lng: body.lng } : undefined);
  return { online: body.online };
});
