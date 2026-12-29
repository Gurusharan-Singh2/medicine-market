"use client";
import { ChevronRight, MapPin } from "lucide-react";

/** Shown until the customer has a delivery location; the whole card opens the location picker. */
export function SetLocationCard() {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event("open-location"))} className="flex w-full items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-3 text-left text-sm transition hover:bg-brand-100">
      <MapPin className="size-5 shrink-0 text-brand-600" aria-hidden />
      <span className="flex-1">Set your delivery location to see prices and availability from pharmacies near you.</span>
      <span className="flex shrink-0 items-center font-bold text-brand-700">Set <ChevronRight className="size-4" aria-hidden /></span>
    </button>
  );
}
