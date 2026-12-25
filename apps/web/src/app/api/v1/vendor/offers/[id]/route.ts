import { intParam, route } from "@/lib/api";
import { vendorRespond } from "@medical/core";
import { vendorRespondSchema } from "@medical/validation";
export const POST = route({ roles: ["vendor"], body: vendorRespondSchema }, async ({ user, params, body }) => ({ accepted: await vendorRespond(user!.id, intParam(params.id), body.accept, body.reason) }));
