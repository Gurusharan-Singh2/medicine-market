import { loginReason } from "@/lib/login-reason";
import { portalOfPath, PORTALS, safeNext } from "@/lib/portals";
import { getSetting, googleAuthReady } from "@medical/core";
import { redirect } from "next/navigation";
import { LoginForm } from "./login-form";
import { LoginScene } from "./scene";

export const metadata = { title: "Login", robots: { index: false } };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const portal = next?.startsWith("/") ? portalOfPath(next.split(/[?#]/)[0]!) : "shop";
  if (portal !== "shop") redirect(`${PORTALS[portal].login}?next=${encodeURIComponent(next!)}`);
  const to = safeNext("shop", next);
  const [otpCfg, reason] = await Promise.all([getSetting("otp"), loginReason(to)]);
  return (
    <LoginScene>
      <LoginForm
        next={to}
        reason={reason}
        googleEnabled={googleAuthReady()}
        showGoogle={otpCfg.googleEnabled !== false}
        initialError={error}
      />
    </LoginScene>
  );
}
