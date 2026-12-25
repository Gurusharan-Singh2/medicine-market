import { route, SESSION_COOKIE } from "@/lib/api";
import { destroySession } from "@medical/core";
import { cookies } from "next/headers";

export const POST = route({}, async () => {
  const jar = await cookies();
  const t = jar.get(SESSION_COOKIE)?.value;
  if (t) await destroySession(t);
  jar.delete(SESSION_COOKIE);
  return { ok: true };
});
