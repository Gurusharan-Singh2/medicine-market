import { PORTALS } from "@/lib/portals";
import Link from "next/link";
import type { ReactNode } from "react";

/** Customer login: a pharmacist with an order, beside the form on wide screens and above it on phones. */
export function LoginScene({ children }: { children: ReactNode }) {
  return (
    <div data-login className="login-page relative bg-white md:grid md:grid-cols-[47%_1fr]">
      <picture className="hidden md:block">
        <source media="(min-width: 768px)" srcSet="/login/pharmacist.webp" />
        {/* The empty picture keeps phones from loading the large photo. */}
        <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="A pharmacist holding a paper bag with an order" fetchPriority="high" className="sticky top-[104px] h-[calc(100dvh-104px)] min-h-[520px] w-full object-cover object-[45%_30%]" />
      </picture>
      <div className="mx-auto flex min-h-[calc(100dvh-110px)] w-full max-w-[440px] flex-col px-5 pb-[calc(var(--safe-bottom)+0.75rem)] pt-4 md:min-h-[calc(100dvh-104px)] md:max-w-[540px] md:px-8 md:pt-6">
        <picture className="login-photo block md:hidden">
          <source media="(max-width: 767px)" srcSet="/login/pharmacist-phone.webp" />
          <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="A pharmacist holding a paper bag with an order" fetchPriority="high" className="h-[clamp(120px,26dvh,260px)] w-full rounded-[30px] object-cover object-[50%_35%]" />
        </picture>
        <div className="mt-6 md:mt-auto">{children}</div>
        <nav aria-label="Partner logins" className="mt-auto flex flex-wrap items-center justify-center gap-x-3 pt-4 text-[13px] text-ink-3">
          Work with us?
          {([["Delivery", "delivery"], ["Pharmacy", "vendor"], ["Lab", "lab"], ["Doctor", "doctor"]] as const).map(([label, portal]) => <Link key={portal} href={PORTALS[portal].login} className="py-2 font-semibold text-ink-2 underline-offset-[3px] hover:underline">{label}</Link>)}
        </nav>
      </div>
    </div>
  );
}
