import { route, sessionCookieOptions } from "@/lib/api";
import { keepLocationAfterLogin } from "@/lib/location";
import { portalOfRole, PORTALS } from "@/lib/portals";
import { createSession, passwordLogin } from "@medical/core";
import { passwordLoginSchema } from "@medical/validation";
import { cookies } from "next/headers";

/** Password login of one portal. Accounts of another portal are refused; the other portals' logins in this browser stay as they are. */
export const POST = route({ body: passwordLoginSchema }, async ({ body, ip, req }) => {
  const res = await passwordLogin(body.email, body.password, body.totp, ip, body.portal ? PORTALS[body.portal].roles : undefined);
  if ("needsTotp" in res) return { needsTotp: true };
  const { token, expiresAt } = await createSession(res, req.headers.get("user-agent"), ip);
  const { cookie, home } = PORTALS[portalOfRole(res.role)];
  (await cookies()).set(cookie, token, sessionCookieOptions(expiresAt));
  await keepLocationAfterLogin(res);
  return { user: { id: res.id, role: res.role, name: res.name }, redirect: home };
});
