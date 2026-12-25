import { route } from "@/lib/api";
import { requestOtp } from "@medical/core";
import { otpRequestSchema } from "@medical/validation";

export const POST = route({ body: otpRequestSchema }, async ({ body, ip }) => requestOtp(body.target, ip));
