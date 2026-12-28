"use client";
import { cn } from "@/lib/utils";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Headings that suppliers write inside one long text. Opened, each one starts on its own line. */
const HEADINGS = ["Key Ingredients", "Ingredients", "Indications", "Net Quantity", "Product Form", "Diet Type", "Key Benefits", "Benefits", "Uses", "Directions for Use", "Directions", "How to use", "Dosage", "Side Effects", "Safety Information", "Warnings", "Storage"];
const SPLIT = new RegExp(`(?:^|\\s)(${HEADINGS.join("|")}):\\s*`);

/** A text as parts: the opening words, then a heading with its text. */
function partsOf(text: string) {
  const bits = text.split(SPLIT);
  const parts: { title?: string; body: string }[] = bits[0]!.trim() ? [{ body: bits[0]!.trim() }] : [];
  for (let i = 1; i < bits.length; i += 2) parts.push({ title: bits[i], body: bits[i + 1]!.trim() });
  return parts;
}

/** Shows three lines of a long text; "Read more" opens the rest. */
export function ReadMore({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(text.length > 180);
  const box = useRef<HTMLDivElement>(null);
  // The button is only there when the three lines really cut something off, also after the screen is turned.
  useEffect(() => {
    const el = box.current;
    if (!el || open) return;
    const check = () => setLong(el.scrollHeight > el.clientHeight + 1);
    check();
    const o = new ResizeObserver(check);
    o.observe(el);
    return () => o.disconnect();
  }, [text, open]);
  function toggle() {
    if (open && box.current && box.current.getBoundingClientRect().top < 0) box.current.parentElement?.scrollIntoView({ block: "center" });
    setOpen(!open);
  }
  return (
    <div>
      <div ref={box} id="about-text" className={cn("text-ink-2", open ? "space-y-2" : "line-clamp-3")}>
        {open ? partsOf(text).map((p, i) => <p key={i}>{p.title && <b className="font-semibold text-ink">{p.title}: </b>}{p.body}</p>) : text}
      </div>
      {long && (
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls="about-text" className="-ml-1 mt-0.5 inline-flex min-h-9 items-center gap-1 px-1 text-sm font-semibold text-brand-700 hover:underline">
          {open ? "Read less" : "Read more"} <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
        </button>
      )}
    </div>
  );
}
