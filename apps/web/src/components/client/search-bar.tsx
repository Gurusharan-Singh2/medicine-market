"use client";
import { Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const HINTS = ["paracetamol", "vitamin D3", "thermometer", "cough syrup", "fever", "sunscreen"];

/** Keeps every search box (desktop + mobile header) showing the same text. */
const announce = (text: string) => window.dispatchEvent(new CustomEvent("search-set", { detail: text }));

/**
 * Header search. Focusing it opens the search page; typing updates the results live
 * (debounced, replacing the history entry so Back leaves the search page in one step).
 */
export function SearchBar() {
  const router = useRouter();
  const path = usePathname();
  const onSearch = path === "/search";
  const [q, setQ] = useState("");
  const [hint, setHint] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setInterval(() => setHint((h) => (h + 1) % HINTS.length), 2500);
    return () => clearInterval(t);
  }, []);
  // Sync from the URL when arriving on / leaving the search page.
  useEffect(() => {
    setQ(onSearch ? (new URLSearchParams(location.search).get("q") ?? "") : "");
  }, [onSearch]);
  useEffect(() => {
    const h = (e: Event) => setQ((e as CustomEvent<string>).detail);
    window.addEventListener("search-set", h);
    return () => window.removeEventListener("search-set", h);
  }, []);

  function go(text: string, immediate = false) {
    if (timer.current) clearTimeout(timer.current);
    const run = () => {
      const t = text.trim();
      const url = t ? `/search?q=${encodeURIComponent(t)}` : "/search";
      window.dispatchEvent(new Event("nav-start"));
      if (location.pathname === "/search") router.replace(url, { scroll: false });
      else router.push(url);
    };
    if (immediate) run();
    else timer.current = setTimeout(run, 300);
  }

  return (
    <div className="relative w-full">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go(q, true);
          input.current?.blur();
        }}
      >
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-brand-600" />
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            announce(e.target.value);
            go(e.target.value);
          }}
          onFocus={() => {
            if (!onSearch) router.push(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : "/search");
          }}
          placeholder={`Search "${HINTS[hint]}"`}
          enterKeyHint="search"
          className="h-11 w-full truncate rounded-full border border-transparent bg-white pl-11 pr-10 text-[15px] transition focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-100 md:bg-bg-2 md:hover:border-line"
          aria-label="Search medicines and health products"
        />
        {q && (
          <button
            type="button"
            onClick={() => {
              setQ("");
              announce("");
              go("", true);
              input.current?.focus();
            }}
            className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-ink-2 hover:bg-bg-2"
            aria-label="Clear search"
          >
            <X className="size-5" />
          </button>
        )}
      </form>
    </div>
  );
}
