"use client";
import Link from "next/link";
import { useEffect, type ComponentProps } from "react";

/** Puts the search of this page into the search box, except while the customer is typing in it. */
export function SearchSync({ q }: { q: string }) {
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("search-url", { detail: q }));
  }, [q]);
  return null;
}

/** A suggested search: the box shows the term at once, so that it can be changed. */
export function SearchLink({ term, ...rest }: { term: string } & Omit<ComponentProps<typeof Link>, "href">) {
  return (
    <Link
      {...rest}
      href={`/search?q=${encodeURIComponent(term)}`}
      onClick={() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        window.dispatchEvent(new CustomEvent("search-set", { detail: term }));
      }}
    />
  );
}
