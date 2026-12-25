import { route, SESSION_COOKIE, sessionCookieOptions } from "@/lib/api";
import { createSession, PORTAL_HOME, passwordLogin } from "@medical/core";
import { passwordLoginSchema } from "@medical/validation";
import { cookies } from "next/headers";

export const POST = route({ body: passwordLoginSchema }, async ({ body, ip, req }) => {
  const res = await passwordLogin(body.email, body.password, body.totp, ip);
  if ("needsTotp" in res) return { needsTotp: true };
  const { token, expiresAt } = await createSession(res, req.headers.get("user-agent"), ip);
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
  return { user: { id: res.id, role: res.role, name: res.name }, redirect: PORTAL_HOME[res.role] };
});
