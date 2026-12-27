"use client";
import { Snow } from "@/components/shop/snow";
import { cn } from "@/lib/utils";
import { usePathname } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";

export interface HeaderNotice {
  /** "theme" shows on the themed phone home page only; "surge" and "paused" show on every shop page and screen size. */
  kind: "theme" | "surge" | "paused";
  title: string;
  text: string;
}

const STRIP: Record<HeaderNotice["kind"], { bg: string; title: string }> = {
  theme: { bg: "#def3f0", title: "text-[#0a5f60]" },
  surge: { bg: "#fff0c7", title: "text-[#7a4500]" },
  paused: { bg: "#fde0db", title: "text-[#96201a]" },
};

/**
 * Sticky header frame. On the home page, phones get the active theme's colour (styles: `[data-themed]` in globals.css).
 * The notice strip above the header scrolls away with the page.
 */
export function HeaderShell({ theme, notice, children }: { theme: { from: string; snow: boolean } | null; notice: HeaderNotice | null; children: ReactNode }) {
  const path = usePathname();
  const login = path === "/login"; // on phones this page is a full screen with a way back of its own
  const paying = path === "/checkout" || path.startsWith("/pay/"); // a slim bar of their own, nothing that leads away
  const themed = !!theme && path === "/";
  const vars = theme && themed ? ({ "--theme-from": theme.from } as CSSProperties) : undefined;
  const strip = notice && (notice.kind !== "theme" || themed) ? STRIP[notice.kind] : null;
  return (
    <>
      {notice && strip && (
        <div role={notice.kind === "theme" ? undefined : "status"} style={{ ...vars, "--strip": strip.bg, background: strip.bg } as CSSProperties} className={cn("text-center", (login || paying) && "max-md:hidden", notice.kind === "theme" && "md:hidden")}>
          <p className={cn("px-4 pt-2 text-[13px] font-bold md:text-sm", strip.title)}>{notice.title}</p>
          {notice.text && <p className="px-4 text-xs text-ink-2 md:text-[13px]">{notice.text}</p>}
          <div className="theme-scallop mt-1.5 h-2" aria-hidden />
        </div>
      )}
      <header data-themed={themed || undefined} className={cn(login && "max-md:hidden", paying && "hidden", "sticky top-0 z-40 bg-[#e3f4ea] md:bg-white", !themed && "shadow-[0_1px_0_rgb(16_40_28/0.07)]", "md:shadow-[0_1px_0_rgb(16_40_28/0.07)]")} style={{ paddingTop: "var(--safe-top)", ...vars }}>
        {themed && theme.snow && <Snow flakes={14} />}
        {children}
      </header>
    </>
  );
}
