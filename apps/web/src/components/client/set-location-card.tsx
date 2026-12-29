import { MapPin } from "lucide-react";
import { OpenLocationButton } from "./open-location-button";

/** Under the search until the customer has a delivery location. Looks like a field, and opens the location picker. */
export function SetLocationCard() {
  return (
    <OpenLocationButton className="flex h-12 w-full items-center gap-2.5 rounded-xl border border-brand-200 bg-brand-50 pl-3 pr-1.5 text-left text-sm min-[380px]:text-[15px] transition hover:bg-brand-100 md:max-w-md">
      <MapPin className="size-5 shrink-0 text-brand-600" aria-hidden />
      <span className="min-w-0 flex-1 truncate text-ink-2">Enter PIN to check availability</span>
      <span className="grid h-9 shrink-0 place-items-center rounded-lg bg-brand-600 px-3.5 text-sm font-bold text-white">Check</span>
    </OpenLocationButton>
  );
}
