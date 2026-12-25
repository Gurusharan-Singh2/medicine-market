"use client";
import { cn } from "@/lib/utils";
import { usePathname } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";

/**
 * Sticky header frame. On the home page, phones get the active theme's colour (styles: `[data-themed]` in globals.css)
 * and a notice strip above the header that scrolls away. Every other page, and desktop, keeps the normal header.
 */
export function HeaderShell({ theme, notice, children }: { theme: { from: string } | null; notice: { title: string; text: string } | null; children: ReactNode }) {
  const path = usePathname();
  const themed = !!theme && path === "/";
  const vars = theme && themed ? ({ "--theme-from": theme.from } as CSSProperties) : undefined;
  return (
    <>
      {themed && notice && (
        <div style={vars} className="bg-[#def3f0] text-center md:hidden">
          <p className="px-4 pt-2 text-[13px] font-bold text-[#0a5f60]">{notice.title}</p>
          {notice.text && <p className="px-4 text-xs text-ink-2">{notice.text}</p>}
          <div className="theme-scallop mt-1.5 h-2" aria-hidden />
        </div>
      )}
      <header data-themed={themed || undefined} className={cn("sticky top-0 z-40 bg-[#e3f4ea] md:bg-white", !themed && "shadow-[0_1px_0_rgb(16_40_28/0.07)]", "md:shadow-[0_1px_0_rgb(16_40_28/0.07)]")} style={{ paddingTop: "var(--safe-top)", ...vars }}>
        {children}
      </header>
    </>
  );
}
