import { NavProgress } from "@/components/client/nav-progress";
import { Providers } from "@/components/client/providers";
import { BRAND } from "@/lib/utils";
import { HeartPulse } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { PortalLogout } from "./logout";
import { PortalNav, type NavItem } from "./nav";

export function PortalShell({ title, nav, user, children, accent = "bg-brand-500" }: { title: string; nav: NavItem[]; user: { name: string | null; email: string | null }; children: ReactNode; accent?: string }) {
  return (
    <Providers cart={false}>
      <Suspense><NavProgress /></Suspense>
      <div className="min-h-dvh md:grid md:grid-cols-[232px_1fr]">
        <aside className="hidden border-r border-line bg-white md:flex md:flex-col">
          <Link href={nav[0]?.href ?? "/"} className="flex items-center gap-2 px-4 py-4">
            <span className={`grid size-8 place-items-center rounded-lg text-white ${accent}`}><HeartPulse className="size-4" /></span>
            <span className="leading-tight"><span className="block text-sm font-extrabold">{BRAND}</span><span className="block text-[11px] text-ink-3">{title}</span></span>
          </Link>
          <PortalNav items={nav} variant="side" />
          <div className="mt-auto border-t border-line p-3 text-xs">
            <div className="mb-2 truncate font-semibold">{user.name ?? user.email}</div>
            <PortalLogout className="flex h-10 w-full items-center justify-center gap-2 rounded-[10px] border border-line text-sm font-semibold hover:bg-bg-2" />
          </div>
        </aside>
        <div className="min-w-0">
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-white px-4 py-3 md:hidden" style={{ paddingTop: "calc(var(--safe-top) + 0.75rem)" }}>
            <span className="text-sm font-extrabold">{BRAND} · <span className="font-medium text-ink-3">{title}</span></span>
            <span className="flex items-center gap-1"><span className="max-w-[34vw] truncate text-xs text-ink-3">{user.name ?? user.email}</span><PortalLogout iconOnly className="grid size-8 place-items-center rounded-full text-ink-2 hover:bg-bg-2" /></span>
          </header>
          <main className="mx-auto max-w-6xl p-4 pb-24 md:p-6">{children}</main>
          <PortalNav items={nav.slice(0, 5)} variant="bottom" />
        </div>
      </div>
    </Providers>
  );
}
