import { cn } from "@/lib/utils";
import Link from "next/link";

/** A filter with a round picture, for example a kind of test or a medical specialty. Choosing it again switches it off. */
export function RoundLink({ href, name, art, on, tone }: { href: string; name: string; art: string; on: boolean; tone: "teal" | "info" }) {
  const teal = tone === "teal";
  return (
    <Link href={href} scroll={false} aria-current={on ? "true" : undefined} className={cn("flex min-w-[76px] shrink-0 flex-col items-center gap-1.5 px-1 text-center text-xs font-semibold leading-tight", on ? (teal ? "text-teal-600" : "text-info") : "text-ink-2")}>
      <span className={cn("grid size-16 place-items-center rounded-full border-2 bg-white", on ? (teal ? "border-teal-500 bg-teal-50" : "border-info bg-info-bg") : "border-transparent")}>
        {/* eslint-disable-next-line @next/next/no-img-element -- static SVG or uploaded picture */}
        <img src={art} alt="" width={48} height={48} loading="lazy" className="size-11 object-contain" />
      </span>
      {name}
    </Link>
  );
}
