import { requestPortal, route } from "@/lib/api";
import { PORTALS } from "@/lib/portals";
import { destroySession } from "@medical/core";
import { cookies } from "next/headers";

/** Signs out of the portal that asks; logins to other portals stay. */
export const POST = route({}, async ({ req }) => {
  const { cookie } = PORTALS[requestPortal(req)];
  const jar = await cookies();
  const t = jar.get(cookie)?.value;
  if (t) await destroySession(t);
  jar.delete(cookie);
  return { ok: true };
});
