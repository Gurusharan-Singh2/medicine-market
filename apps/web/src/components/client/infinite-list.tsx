"use client";
import { Skeleton } from "@/components/ui";
import { CardSkeleton } from "@/components/shop/skeletons";
import { cn } from "@/lib/utils";
import { RefreshCw } from "lucide-react";
import { unstable_isUnrecognizedActionError, usePathname } from "next/navigation";
import { Fragment, startTransition, useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/** One batch of a list: ready-made cards, and the cursor of the next batch (`null` when the list is finished). */
export interface Chunk {
  items: { id: string | number; node: ReactNode }[];
  next: number | null;
}

/*
 * Batches already loaded, kept while the tab is open. When the customer opens an item and presses Back, the list
 * comes back as long as it was, so the browser can return to the same place. A normal click starts from the top.
 */
const kept = new Map<string, Chunk>();
let wentBack = false;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => { wentBack = true; });
  for (const e of ["click", "submit"]) window.addEventListener(e, () => { wentBack = false; }, true);
}

/** The router's own popstate listener can render the page before the one above runs, so look at the current event too. */
const isBack = () => wentBack || (typeof window !== "undefined" && window.event?.type === "popstate");

/** Start loading 500px before the end of the list is on screen, or when a fast scroll already went past it. */
const AHEAD = "1000000px 0px 500px 0px";

function Placeholder({ kind }: { kind: "product" | "card" | "row" | "section" }) {
  if (kind === "product") return <CardSkeleton />;
  return <Skeleton className={cn("rounded-card", { card: "h-36", row: "h-24", section: "h-64" }[kind])} />;
}

/**
 * A list that loads the next batch when the customer scrolls near its end.
 * The first batch is rendered by the server; `load` is a server action that returns the following ones.
 * Give it a `key` with everything that changes the list (filters, location, customer), so that it starts again.
 */
export function InfiniteList({ first, load, id, className, placeholder = "card", placeholders = 4, end }: {
  first: Chunk;
  load: (cursor: number) => Promise<Chunk>;
  /** Same value as `key`. */
  id: string;
  className?: string;
  placeholder?: "product" | "card" | "row" | "section";
  placeholders?: number;
  /** Shown after the last batch, once more than one batch was loaded. */
  end?: string;
}) {
  const keep = `${usePathname()}|${id}`;
  const [more, setMore] = useState<Chunk>(() => (isBack() && kept.get(keep)) || { items: [], next: first.next });
  const [state, setState] = useState<"idle" | "loading" | "error" | "outdated">("idle");
  const busy = useRef(false);
  const sentinel = useRef<HTMLDivElement>(null);

  const loadMore = useCallback(async () => {
    if (busy.current || more.next === null) return;
    busy.current = true;
    setState("loading");
    try {
      const c = await load(more.next);
      // A transition: the new cards may still be waiting for their code, and without it React would replace the whole
      // page with its loading screen for a moment, which also loses the scroll position.
      startTransition(() => {
        setMore({ items: [...more.items, ...c.items], next: c.next });
        setState("idle");
      });
    } catch (e) {
      // The site was updated while this page was open: its server actions are gone, so only a fresh page helps.
      setState(unstable_isUnrecognizedActionError(e) ? "outdated" : "error");
    } finally {
      busy.current = false;
    }
  }, [load, more]);

  useEffect(() => { kept.set(keep, more); }, [keep, more]);

  // Runs again after each batch: if the end of the list is still near the screen, the next batch is loaded too.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || state !== "idle" || more.next === null) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) void loadMore(); }, { rootMargin: AHEAD });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore, state, more.next]);

  // At the footer, the browser would hold the footer in place while cards are added above it, and every batch would
  // load one after another. Without this "scroll anchoring" the new cards simply push the footer down.
  const unfinished = more.next !== null;
  useEffect(() => {
    if (!unfinished) return;
    // Chrome needs it on both elements to switch it off for the page.
    const page = [document.documentElement, document.body];
    for (const el of page) el.style.setProperty("overflow-anchor", "none");
    return () => { for (const el of page) el.style.removeProperty("overflow-anchor"); };
  }, [unfinished]);

  // The first batch can change (something new or deleted), so an item may be in both parts: show it once.
  const seen = new Set<string | number>();
  const items = [...first.items, ...more.items].filter((x) => !seen.has(x.id) && seen.add(x.id));

  return (
    <div>
      <div className={className} aria-busy={state === "loading"}>
        {items.map((x) => <Fragment key={x.id}>{x.node}</Fragment>)}
        {state === "loading" && Array.from({ length: placeholders }, (_, i) => <Placeholder key={`p${more.next}-${i}`} kind={placeholder} />)}
      </div>
      <div ref={sentinel} aria-hidden className="h-px" />
      <p role="status" className="sr-only">{state === "loading" ? "Loading more" : ""}</p>
      {(state === "error" || state === "outdated") && (
        <div className="flex flex-col items-center gap-2 py-6 text-sm text-ink-2" role="alert">
          {state === "error" ? "Could not load more. Check your internet connection." : "This page is out of date. Refresh to see more."}
          <button type="button" onClick={() => (state === "error" ? void loadMore() : window.location.reload())} className="flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-4 font-semibold hover:bg-bg-2"><RefreshCw className="size-4" /> {state === "error" ? "Try again" : "Refresh"}</button>
        </div>
      )}
      {end && more.next === null && more.items.length > 0 && <p className="py-6 text-center text-xs text-ink-3">{end}</p>}
    </div>
  );
}
