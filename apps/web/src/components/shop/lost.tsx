import { BRAND } from "@/lib/utils";
import { HeartPulse, Search } from "lucide-react";
import type { ReactNode } from "react";

/** Full page for a wrong link or a failure. It needs no database, so it also works when that is the problem. */
export function LostPage({ title, text, children, search }: { title: string; text: string; children?: ReactNode; search?: boolean }) {
  return (
    <main className="flex min-h-dvh flex-col bg-bg-2 px-5 pb-10 pt-[calc(var(--safe-top)+1.25rem)]">
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load gets a broken page going again */}
      <a href="/" className="mx-auto flex items-center gap-2 text-xl font-extrabold tracking-tight text-brand-700"><span className="grid size-10 place-items-center rounded-[14px] bg-gradient-to-br from-[#2bb26d] to-brand-700 text-white"><HeartPulse className="size-[22px]" aria-hidden /></span>{BRAND}</a>
      <div className="m-auto w-full max-w-md py-8 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- static SVG */}
        <img src="/health/partners/delivery.svg" alt="" width={250} height={180} className="mx-auto w-60" />
        <h1 className="mt-4 text-balance text-[28px] font-extrabold leading-tight tracking-tight">{title}</h1>
        <p className="mx-auto mt-2 max-w-sm text-[15px] text-ink-2">{text}</p>
        {search && (
          <form action="/search" className="mt-6 flex h-14 items-center gap-3 rounded-2xl border border-line bg-white pl-4 pr-1.5 focus-within:border-brand-600">
            <Search className="size-5 shrink-0 text-brand-600" aria-hidden />
            <input name="q" required aria-label="Search medicines" placeholder="Search medicines" className="min-w-0 flex-1 bg-transparent text-base outline-none" />
            <button className="h-11 rounded-xl bg-brand-600 px-5 font-semibold text-white">Search</button>
          </form>
        )}
        <div className="mt-5 flex flex-wrap justify-center gap-3">{children}</div>
      </div>
    </main>
  );
}

export const lostButton = "flex h-12 items-center rounded-xl px-5 font-semibold";
