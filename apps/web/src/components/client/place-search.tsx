"use client";
import { MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { api } from "./fetcher";

export interface Place { label: string; sub?: string; lat: number; lng: number; pincode?: string; deliverable?: boolean }

/** Places for what the customer types, asked 300 ms after the last key. `null` while there is no answer for this text yet. */
export function usePlaceSearch(q: string): Place[] | null {
  const term = q.trim();
  const [found, setFound] = useState<{ term: string; places: Place[] } | null>(null);
  useEffect(() => {
    if (!term) return;
    let current = true;
    const t = setTimeout(() => {
      void api<{ results: Place[] }>(`/api/v1/location/search?q=${encodeURIComponent(term)}`)
        .then((r) => r.results)
        .catch(() => [])
        .then((places) => { if (current) setFound({ term, places }); });
    }, 300);
    return () => { current = false; clearTimeout(t); };
  }, [term]);
  return term && found?.term === term ? found.places : null;
}

/** Words that say nothing about where an address is. */
const COMMON = new Set("house flat floor building near behind opposite road street lane gali ward post office village gram tehsil district main school colony nagar mohalla".split(" "));

/**
 * Looks for the place of a typed address, for example the village in "Chahmalpur Post Saidipur". Only places in the same
 * PIN code with a name from the address count; what the customer wrote first counts most.
 */
export async function locateAddress(a: { line1: string; line2: string; city: string; pincode: string }): Promise<Place | null> {
  const city = a.city.toLowerCase();
  const words = [...new Set((`${a.line2} ${a.line1}`.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter((w) => !COMMON.has(w) && !city.includes(w)))].slice(0, 6);
  if (!words.length) return null;
  const typed = [a.line1, a.line2].filter((x) => x.trim()).join(", ");
  for (const q of new Set([`${typed}, ${a.city} ${a.pincode}`, ...words.slice(0, 3).map((w) => `${w}, ${a.city} ${a.pincode}`)])) {
    const places = await api<{ results: Place[] }>(`/api/v1/location/search?q=${encodeURIComponent(q.slice(0, 100))}`).then((r) => r.results).catch(() => []);
    let best: Place | null = null;
    let top = 0;
    for (const p of places) {
      if (p.pincode !== a.pincode || p.sub?.startsWith("PIN ")) continue; // the whole PIN code is not a place
      const score = words.reduce((n, w, i) => n + (p.label.toLowerCase().includes(w) ? 2 : p.sub?.toLowerCase().includes(w) ? 1 : 0) * (words.length - i), 0);
      if (score > top) [best, top] = [p, score];
    }
    if (best) return best;
  }
  return null;
}

/** The found places, the same in the location window and in the address form. */
export function PlaceResults({ places, onChoose, disabled, className, itemClassName }: { places: Place[]; onChoose: (p: Place) => void; disabled?: boolean; className?: string; itemClassName?: string }) {
  return (
    <ul className={cn("divide-y divide-line", className)}>
      {places.map((p) => (
        <li key={`${p.lat},${p.lng},${p.label},${p.pincode ?? ""}`}>
          <button type="button" disabled={disabled} onClick={() => onChoose(p)} className={cn("flex w-full items-start gap-3 py-3.5 text-left hover:bg-bg-2/60", itemClassName)}>
            <MapPin className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium">{p.label}</span>
              {p.sub && <span className="block truncate text-xs text-ink-3">{p.sub}</span>}
            </span>
            {p.deliverable && <span className="mt-0.5 shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">Delivers</span>}
          </button>
        </li>
      ))}
      {!places.length && <li className="py-8 text-center text-sm text-ink-3">No matching places. Try your area name or 6-digit PIN code.</li>}
    </ul>
  );
}
