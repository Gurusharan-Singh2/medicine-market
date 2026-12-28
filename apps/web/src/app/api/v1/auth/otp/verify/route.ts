import { route, sessionCookieOptions } from "@/lib/api";
import { keepLocationAfterLogin } from "@/lib/location";
import { portalOfRole, PORTALS } from "@/lib/portals";
import { createSession, mergeGuestCart, PORTAL_HOME, verifyOtp } from "@medical/core";
import { otpVerifySchema } from "@medical/validation";
import { cookies } from "next/headers";

export const POST = route({ body: otpVerifySchema }, async ({ body, ip, req }) => {
  const native = req.headers.get("x-client") === "native"; // the mobile app keeps its own token, for every kind of partner
  const user = await verifyOtp(body.target, body.code, ip, native ? undefined : PORTALS.shop.roles);
  const { token, expiresAt } = await createSession(user, req.headers.get("user-agent"), ip);
  const jar = await cookies();
  await mergeGuestCart(user.id, jar.get("mh_cart")?.value ?? null); // guest → user cart sync
  jar.delete("mh_cart");
  await keepLocationAfterLogin(user);
  jar.set(PORTALS[portalOfRole(user.role)].cookie, token, sessionCookieOptions(expiresAt));
  return { user: { id: user.id, role: user.role, name: user.name }, redirect: PORTAL_HOME[user.role], token: native ? token : undefined };
});
