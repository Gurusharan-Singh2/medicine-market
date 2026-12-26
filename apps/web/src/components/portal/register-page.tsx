import { Providers } from "@/components/client/providers";
import { LOGIN_COLOR, PORTALS } from "@/lib/portals";
import Link from "next/link";
import type { ReactNode } from "react";
import { LOOK, PortalMark } from "./login-page";
import { BLUE, TEAL } from "./shells";

/** Registration in the colours of the portal: a short coloured top, then the form. */
export function PortalRegisterPage({ portal, title, text, children }: { portal: "delivery" | "vendor"; title: string; text: string; children: ReactNode }) {
  const color = LOGIN_COLOR[portal];
  return (
    <Providers cart={false}>
      <div style={portal === "delivery" ? BLUE : TEAL} className="min-h-dvh bg-bg-2">
        <header className="overflow-hidden px-4 pb-20 text-white sm:px-8" style={{ background: color, paddingTop: "calc(var(--safe-top) + 1.25rem)" }}>
          <div className="relative mx-auto max-w-2xl">
            <PortalMark color={color} name={LOOK[portal].name} />
            <div className="mt-6 flex items-end justify-between gap-4">
              <div><h1 className="text-[clamp(1.75rem,7.5vw,2.75rem)] font-extrabold leading-[1.06] tracking-tight text-balance">{title}</h1><p className="mt-2 max-w-md text-[15px] text-white/85">{text}</p></div>
              <img src={LOOK[portal].art} alt="" className="hidden h-28 shrink-0 min-[480px]:block" />{/* eslint-disable-line @next/next/no-img-element -- small SVG */}
            </div>
          </div>
        </header>
        <main className="mx-auto -mt-14 max-w-2xl px-4 pb-10 sm:px-8 md:px-0">
          {children}
          <p className="mt-5 text-center text-[15px] text-ink-3">Already registered? <Link href={PORTALS[portal].login} className="font-bold text-brand-700">Sign in</Link></p>
        </main>
      </div>
    </Providers>
  );
}
