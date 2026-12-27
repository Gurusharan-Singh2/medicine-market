import { sessionCookieOptions } from "@/lib/api";
import { portalOfRole, PORTALS } from "@/lib/portals";
import { createSession, googleLogin, mergeGuestCart, PORTAL_HOME } from "@medical/core";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

function originOf(req: Request): string {
  const url = new URL(req.url);
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  return `${proto}://${host}`;
}

export async function GET(req: Request) {
  const origin = originOf(req);
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const errParam = url.searchParams.get("error");
  const jar = await cookies();
  const savedState = jar.get("nw_g_state")?.value;
  const savedNext = jar.get("nw_g_next")?.value;
  jar.delete("nw_g_state");
  jar.delete("nw_g_next");

  if (errParam || !code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(`${origin}/login?error=google_failed`);
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(`${origin}/login?error=google_not_configured`);
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${origin}/api/v1/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    if (!tokenRes.ok) throw new Error("Google token exchange failed");
    const tokens = (await tokenRes.json()) as { access_token?: string };
    if (!tokens.access_token) throw new Error("Missing Google access token");

    const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!profileRes.ok) throw new Error("Google profile fetch failed");
    const profile = (await profileRes.json()) as { email?: string; email_verified?: boolean; name?: string };
    if (!profile.email || profile.email_verified === false) throw new Error("Google email not verified");

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "0.0.0.0";
    const user = await googleLogin(profile.email, profile.name ?? null, ip);
    const { token, expiresAt } = await createSession(user, req.headers.get("user-agent"), ip);
    await mergeGuestCart(user.id, jar.get("mh_cart")?.value ?? null);
    jar.delete("mh_cart");
    jar.set(PORTALS[portalOfRole(user.role)].cookie, token, sessionCookieOptions(expiresAt));

    const target = savedNext && savedNext.startsWith("/") && !savedNext.startsWith("//") && savedNext !== "/" ? savedNext : PORTAL_HOME[user.role];
    return NextResponse.redirect(`${origin}${target}`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Google sign-in failed";
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(msg)}`);
  }
}
