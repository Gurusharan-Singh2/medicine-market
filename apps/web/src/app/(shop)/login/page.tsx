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
  const otpCfg = await getSetting("otp");
  return (
    <LoginScene>
      <LoginForm
        next={safeNext("shop", next)}
        googleEnabled={googleAuthReady()}
        showGoogle={otpCfg.googleEnabled !== false}
        initialError={error}
      />
    </LoginScene>
  );
}
