import { route } from "@/lib/api";
import { setConsultPhone } from "@medical/core";
import { phone } from "@medical/validation";
import { z } from "zod";

/** The number the doctor calls. */
export const PUT = route({ auth: true, body: z.object({ phone }) }, async ({ user, params, body }) => setConsultPhone(user!.id, params.code ?? "", body.phone));
