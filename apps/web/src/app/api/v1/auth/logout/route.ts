import { requestPortal, route } from "@/lib/api";
import { PORTALS } from "@/lib/portals";
import { destroySession, getSessionUser, logger, partnerSignedOut } from "@medical/core";
import { cookies } from "next/headers";

/** Signs out of the portal that asks; logins to other portals stay. */
export const POST = route({}, async ({ req }) => {
  const { cookie } = PORTALS[requestPortal(req)];
  const jar = await cookies();
  const t = jar.get(cookie)?.value;
  const user = await getSessionUser(t);
  if (t) await destroySession(t);
  // Signing out must work even if this fails; the live map checks the login as well.
  if (user?.role === "delivery") await partnerSignedOut(user.id).catch((err) => logger.error({ err }, "rider sign-out"));
  jar.delete(cookie);
  return { ok: true };
});
