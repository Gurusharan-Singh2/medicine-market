import { createHmac, timingSafeEqual } from "node:crypto";
import { sessionCookieOptions } from "@/lib/api";
import { portalOfRole, PORTALS } from "@/lib/portals";
import { keepLocationAfterLogin } from "@/lib/location";
import { createSession, googleLogin, logger, mergeGuestCart, PORTAL_HOME } from "@medical/core";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

function originOf(req: Request): string {
  const url = new URL(req.url);
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  return `${proto}://${host}`;
}

function verifyState(raw: string | null, secret: string): string | null {
  if (!raw || !raw.includes(".")) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return null;
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { x?: string; t?: number };
    if (!parsed.t || Date.now() - parsed.t > 10 * 60_000 || Date.now() < parsed.t - 60_000) return null;
    return parsed.x && parsed.x.startsWith("/") && !parsed.x.startsWith("//") ? parsed.x : "/";
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const origin = originOf(req);
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const errParam = url.searchParams.get("error");
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  const fail = (reason: string) => {
    logger.warn({ reason, errParam, hasCode: !!code, hasState: !!state }, "google oauth failed");
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(reason)}`);
  };

  if (errParam) return fail(`google_${errParam}`);
  if (!clientId || !clientSecret) return fail("google_not_configured");
  if (!code) return fail("google_missing_code");

  const savedNext = verifyState(state, process.env.APP_ENCRYPTION_KEY || clientSecret);
  if (!savedNext) return fail("google_state_mismatch");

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
    if (!tokenRes.ok) {
      const errText = await tokenRes.text().catch(() => "");
      logger.warn({ status: tokenRes.status, err: errText.slice(0, 200) }, "google token exchange failed");
      throw new Error("Google token exchange failed");
    }
    const tokens = (await tokenRes.json()) as { access_token?: string };
    if (!tokens.access_token) throw new Error("Missing Google access token");

    const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!profileRes.ok) throw new Error("Google profile fetch failed");
    const profile = (await profileRes.json()) as { email?: string; email_verified?: boolean; name?: string };
    if (!profile.email || profile.email_verified === false) throw new Error("Google email not verified");

    const jar = await cookies();
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "0.0.0.0";
    const user = await googleLogin(profile.email, profile.name ?? null, ip);
    const { token, expiresAt } = await createSession(user, req.headers.get("user-agent"), ip);
    await mergeGuestCart(user.id, jar.get("mh_cart")?.value ?? null);
    await keepLocationAfterLogin(user);

    const target = savedNext !== "/" ? savedNext : PORTAL_HOME[user.role];
    const res = NextResponse.redirect(`${origin}${target}`);
    res.cookies.delete("mh_cart");
    res.cookies.set(PORTALS[portalOfRole(user.role)].cookie, token, sessionCookieOptions(expiresAt));
    return res;
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Google sign-in failed");
  }
}
