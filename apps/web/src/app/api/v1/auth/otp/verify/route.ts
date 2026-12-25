import { route, SESSION_COOKIE, sessionCookieOptions } from "@/lib/api";
import { createSession, mergeGuestCart, PORTAL_HOME, verifyOtp } from "@medical/core";
import { otpVerifySchema } from "@medical/validation";
import { cookies } from "next/headers";

export const POST = route({ body: otpVerifySchema }, async ({ body, ip, req }) => {
  const user = await verifyOtp(body.target, body.code, ip);
  const { token, expiresAt } = await createSession(user, req.headers.get("user-agent"), ip);
  const jar = await cookies();
  await mergeGuestCart(user.id, jar.get("mh_cart")?.value ?? null); // guest → user cart sync
  jar.delete("mh_cart");
  jar.set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
  return { user: { id: user.id, role: user.role, name: user.name }, redirect: PORTAL_HOME[user.role], token: req.headers.get("x-client") === "native" ? token : undefined };
});
