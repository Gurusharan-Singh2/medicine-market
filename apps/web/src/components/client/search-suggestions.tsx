"use client";
import { CategoryIcon } from "@/components/shop/icons";
import { Pill, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "./fetcher";

interface Sug { text: string; kind: "keyword" | "category" | "product"; href: string; icon?: string; form?: string }

/** Typed words in grey, the rest bold — like "Fever **thermometer**". */
function Highlight({ text, q }: { text: string; q: string }) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return (
    <>
      {text.split(/(\s+)/).map((t, i) => {
        const typed = words.some((w) => t.toLowerCase().startsWith(w));
        return <span key={i} className={typed ? "font-normal text-ink-2" : "font-semibold text-ink"}>{t}</span>;
      })}
    </>
  );
}

export function SearchSuggestions({ q }: { q: string }) {
  const [items, setItems] = useState<Sug[]>([]);
  useEffect(() => {
    let alive = true;
    void api<{ suggestions: Sug[] }>(`/api/v1/search/suggest?q=${encodeURIComponent(q)}`)
      .then((r) => alive && setItems(r.suggestions))
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, [q]);
  if (!items.length) return null;
  return (
    <ul className="mb-6 space-y-1" aria-label="Search suggestions">
      {items.map((s) => (
        <li key={s.href + s.text}>
          <Link
            href={s.href}
            onClick={() => s.kind === "keyword" && window.dispatchEvent(new CustomEvent("search-set", { detail: decodeURIComponent(s.href.split("q=")[1] ?? "").replace(/\+/g, " ") }))}
            replace={s.kind === "keyword"}
            className="flex items-center gap-3 rounded-xl py-1.5 pr-3 hover:bg-bg-2"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-white text-brand-600">
              {s.kind === "category" ? <CategoryIcon name={s.icon ?? ""} className="size-5" /> : s.kind === "product" ? <Pill className="size-5" /> : <Search className="size-4 text-ink-2" />}
            </span>
            <span className="min-w-0 flex-1 truncate text-[17px]"><Highlight text={s.text} q={q} /></span>
            {s.kind === "category" && <span className="shrink-0 text-xs text-ink-3">Category</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
