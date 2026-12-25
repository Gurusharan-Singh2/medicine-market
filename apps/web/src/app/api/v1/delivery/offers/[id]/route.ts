import { intParam, route } from "@/lib/api";
import { partnerRespond } from "@medical/core";
import { partnerRespondSchema } from "@medical/validation";
export const POST = route({ roles: ["delivery"], body: partnerRespondSchema }, async ({ user, params, body }) => ({ accepted: await partnerRespond(user!.id, intParam(params.id), body.accept, body.reason) }));
