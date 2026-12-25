import { route } from "@/lib/api";
import { PREVIEW_COOKIE } from "@/lib/storefront";
import { cookies } from "next/headers";

/** Shows one theme to this admin only (`?theme=diwali`), or stops the preview (no `theme`). */
export const GET = route({ roles: ["admin"], permission: "coupons.manage" }, async ({ req }) => {
  const theme = new URL(req.url).searchParams.get("theme") ?? "";
  const c = await cookies();
  if (/^[a-z0-9-]{1,60}$/.test(theme)) c.set(PREVIEW_COOKIE, theme, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 3600 });
  else c.delete(PREVIEW_COOKIE);
  return new Response(null, { status: 303, headers: { Location: "/" } });
});
