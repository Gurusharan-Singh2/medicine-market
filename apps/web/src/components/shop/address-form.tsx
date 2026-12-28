"use client";
import { HOME_CITY } from "@/lib/home-city";
import { api, ApiError } from "@/components/client/fetcher";
import { Map } from "@/components/client/map";
import { locateAddress, PlaceResults, usePlaceSearch, type Place } from "@/components/client/place-search";
import { useToast } from "@/components/client/toast";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import { zodResolver } from "@hookform/resolvers/zod";
import type { AddressTodo } from "@medical/core";
import { addressSchema } from "@medical/validation";
import { ArrowLeft, Briefcase, CheckCircle2, Crosshair, Home, Loader2, MapPin, Search, Users, X, XCircle } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type InputHTMLAttributes, type Ref } from "react";
import { createPortal } from "react-dom";
import { useForm } from "react-hook-form";
import type { z } from "zod";

type Form = z.input<typeof addressSchema>;
type Point = { lat: number; lng: number };
interface FoundPlace { pincode?: string; city?: string; area?: string }

export interface EditableAddress { id: number; label: string; recipientName: string; phone: string; line1: string; line2: string | null; landmark: string | null; city: string; pincode: string; lat: number; lng: number; isDefault: boolean; todo?: AddressTodo }

const LABELS = [["Home", Home], ["Work", Briefcase], ["Family", Users]] as const;

/** Input with its label inside: large while empty, small above the text otherwise. `auto`: the text came from the map. */
function FloatField({ label, error, auto, className, ...input }: { label: string; error?: string; auto?: boolean; ref?: Ref<HTMLInputElement> } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={cn("block min-w-0", className)}>
      <span className="relative block">
        <input
          {...input}
          placeholder=" "
          aria-invalid={!!error}
          className={cn(
            "peer h-14 w-full rounded-[14px] border-[1.5px] px-3.5 pb-1.5 pt-[22px] text-base font-semibold text-ink outline-none! transition-[border-color,box-shadow,background-color] focus:border-brand-600 focus:ring-[3px] focus:ring-brand-100 md:text-[15px]",
            error ? "border-danger bg-white" : auto ? "border-[#cfe8da] bg-[#f1f9f4]" : "border-line bg-white",
          )}
        />
        <span className="pointer-events-none absolute left-[15px] right-3 top-2 origin-left truncate text-[11.5px] font-medium text-ink-3 transition-all peer-placeholder-shown:top-[17px] peer-placeholder-shown:text-[15px] peer-focus:top-2 peer-focus:text-[11.5px]">{label}</span>
      </span>
      {error && <span className="mt-1 block px-1 text-xs text-danger">{error}</span>}
    </label>
  );
}

/** The same place search as in the location window. The chosen place moves the pin and fills in the form. */
function PlaceSearch({ onChoose, className }: { onChoose: (p: Place) => void; className?: string }) {
  const [q, setQ] = useState("");
  const places = usePlaceSearch(q);
  const choose = (p: Place) => { setQ(""); onChoose(p); };
  return (
    <div className={className}>
      <div className="flex h-11 items-center gap-2.5 rounded-[14px] bg-white px-4 shadow-[0_3px_14px_rgb(0_0_0/0.16)] focus-within:ring-2 focus-within:ring-brand-500 md:h-12">
        <Search className="size-[18px] shrink-0 text-ink-3" aria-hidden />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault(); // not "save address"
            if (places?.[0]) choose(places[0]);
          }}
          placeholder="Search area or PIN code"
          aria-label="Search area or PIN code"
          className="min-w-0 flex-1 bg-transparent text-base outline-none! md:text-[15px]"
        />
        {q && <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="-mr-2 grid size-8 place-items-center"><X className="size-4 text-ink-3" /></button>}
      </div>
      {places && <PlaceResults places={places} onChoose={choose} className="absolute right-0 top-full mt-2 max-h-80 w-[calc(100vw-28px)] overflow-y-auto rounded-[14px] bg-white shadow-[0_12px_32px_rgb(0_0_0/0.2)] md:w-full" itemClassName="px-3.5 py-3" />}
    </div>
  );
}

/**
 * Add or edit an address: the map next to the form on desktop, above it on phones (full screen).
 * Placing the pin fills in area, PIN code and city.
 */
export function AddressDialog({ initial, address, onSaved, onClose, onBack }: { initial?: Point; address?: EditableAddress; onSaved: (id: number) => void; onClose: () => void; onBack?: () => void }) {
  const toast = useToast();
  const { register, handleSubmit, setValue, getValues, watch, formState } = useForm<Form>({
    resolver: zodResolver(addressSchema),
    defaultValues: address ? { ...address, line2: address.line2 ?? "", landmark: address.landmark ?? "" } : { label: "Home", city: HOME_CITY.address, lat: initial?.lat ?? HOME_CITY.lat, lng: initial?.lng ?? HOME_CITY.lng, isDefault: true },
  });
  const lat = Number(watch("lat"));
  const lng = Number(watch("lng"));
  const pincode = String(watch("pincode") ?? "").trim();
  const label = watch("label") ?? "";
  /** Message under a box: plain words when it is just empty. */
  const err = (name: "recipientName" | "phone" | "line1" | "pincode" | "city") => formState.errors[name] && (String(getValues(name) ?? "").trim() ? formState.errors[name]?.message : "Please fill this in");
  const points = useMemo(() => [{ lat, lng, kind: "pin" as const }], [lat, lng]);
  /** What the map filled in last: in the ref for the logic, in the state to colour the boxes. */
  const filled = useRef<FoundPlace>({});
  /** PIN code that belongs to the pin as it is; only another one, typed by the customer, moves the pin. */
  const pinCode = useRef(address?.pincode);
  const [fromMap, setFromMap] = useState<FoundPlace>({});
  const lastPick = useRef(0);
  const [lookup, setLookup] = useState<"idle" | "busy" | "done" | "none">("idle");
  const [locating, setLocating] = useState(false);
  /** The pin was never put on the house: "busy" while we look for the place, then its name, or "" when we found nothing. */
  const [pinCheck, setPinCheck] = useState<{ busy?: boolean; found: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);

  /** Moves the pin from the centre of the PIN code to the place in the typed address; the customer checks it. */
  async function findPin() {
    setPinCheck({ busy: true, found: "" });
    form.current?.scrollTo({ top: 0, behavior: "smooth" }); // phones: the map is above the form
    const mine = ++lastPick.current;
    const v = getValues();
    const p = await locateAddress({ line1: v.line1 ?? "", line2: v.line2 ?? "", city: v.city ?? "", pincode: String(v.pincode ?? "") });
    if (mine !== lastPick.current) return; // the customer placed the pin meanwhile
    if (p) {
      setValue("lat", p.lat);
      setValue("lng", p.lng);
    }
    setPinCheck({ found: p?.label ?? "" });
  }

  /** The pin was placed (tap, drag, search or GPS): fill in the PIN code, city and area of that place. */
  async function pick(p: Point, chosen?: { pincode?: string; area: string }) {
    setValue("lat", p.lat);
    setValue("lng", p.lng);
    const mine = ++lastPick.current;
    setPinCheck(null);
    setLookup("busy");
    const place = await api<FoundPlace>("/api/v1/location/reverse", { body: { lat: p.lat, lng: p.lng } }).catch((): FoundPlace => ({}));
    if (mine !== lastPick.current) return; // the pin was moved again meanwhile
    const pin = chosen?.pincode ?? place.pincode;
    const next: FoundPlace = {};
    // An area typed by the customer stays; one that came from the map follows the pin.
    // A place chosen in the search replaces it.
    const area = getValues("line2") ?? "";
    const found = chosen?.area || place.area;
    if (found && (chosen || !area.trim() || area === filled.current.area)) {
      setValue("line2", found);
      next.area = found;
    }
    if (place.city) {
      setValue("city", place.city, { shouldValidate: true });
      next.city = place.city;
    }
    if (pin) {
      next.pincode = pin;
    } else if (filled.current.pincode && getValues("pincode") === filled.current.pincode) {
      setValue("pincode", ""); // it belonged to the previous place
    }
    filled.current = next;
    setFromMap(next);
    if (pin) setValue("pincode", pin, { shouldValidate: true });
    setLookup(pin ? "done" : "none");
  }

  function chooseFound(p: Place) {
    // A PIN code outside our areas has no position: show it in the form, with the reason why it can't be saved.
    if (!p.lat && !p.lng) return setValue("pincode", p.pincode ?? "", { shouldValidate: true });
    // Our own areas are "Area, City"; the city has its own box.
    void pick({ lat: p.lat, lng: p.lng }, { pincode: p.pincode, area: p.sub?.startsWith("PIN ") ? p.label.split(",")[0]! : p.label });
  }

  function gps() {
    if (!("geolocation" in navigator)) return toast("Location is not supported on this device", "err");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setLocating(false); void pick({ lat: p.coords.latitude, lng: p.coords.longitude }); },
      () => { setLocating(false); toast("Location permission denied. Place the pin on the map instead.", "err"); },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  // A new address starts at the location the customer has chosen in the shop. Name and number, when still missing, are their own.
  useEffect(() => {
    if (address?.recipientName && address.phone) return;
    if (initial && !address) void pick(initial);
    void api<{ user: { name?: string | null; phone?: string | null } | null }>("/api/v1/auth/me")
      .then(({ user }) => {
        if (user?.name && !getValues("recipientName")) setValue("recipientName", user.name);
        if (user?.phone && !getValues("phone")) setValue("phone", user.phone);
      })
      .catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A saved address whose pin was never placed.
  useEffect(() => {
    if (address?.todo === "pin") void findPin();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    const before = document.body.style.overflow;
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = before;
    };
  }, [onClose]);

  const [pin, setPin] = useState<{ code: string; deliverable: boolean; text: string } | null>(null);

  // Live PIN code check: delivery (and saving an address) is allowed only for PIN codes we serve.
  useEffect(() => {
    if (!/^\d{6}$/.test(pincode)) return setPin(null);
    let alive = true;
    void api<{ deliverable: boolean; areaName?: string; city?: string; lat?: number; lng?: number; reason?: string }>(`/api/v1/location/pincode?code=${pincode}`)
      .then((r) => {
        if (!alive) return;
        setPin({ code: pincode, deliverable: r.deliverable, text: r.deliverable ? `We deliver to ${r.areaName}, ${r.city}` : (r.reason ?? "We don't deliver to this PIN code yet") });
        // Move the map pin into the PIN code area when it is far away (the customer can still fine-tune it),
        // but not when the PIN code came from the pin, or was saved with it.
        const moved = pincode !== pinCode.current && pincode !== filled.current.pincode;
        pinCode.current = pincode;
        if (r.deliverable && moved && r.lat && r.lng && Math.hypot(r.lat - Number(getValues("lat")), r.lng - Number(getValues("lng"))) > 0.05) {
          setValue("lat", r.lat);
          setValue("lng", r.lng);
        }
      })
      .catch(() => alive && setPin(null));
    return () => {
      alive = false;
    };
  }, [pincode]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = handleSubmit(async (values) => {
    const v = { ...values, label: values.label?.trim() || "Other" };
    if (pin && pin.code === v.pincode && !pin.deliverable) return toast(pin.text, "err");
    try {
      const r = address
        ? { id: address.id, ...(await api<{ serviceability: { serviceable: boolean; reason?: string } }>(`/api/v1/addresses?id=${address.id}`, { method: "PUT", body: v })) }
        : await api<{ id: number; serviceability: { serviceable: boolean; reason?: string } }>("/api/v1/addresses", { body: v });
      if (!r.serviceability.serviceable) toast(r.serviceability.reason ?? "This address is outside our delivery area", "err");
      onSaved(r.id);
    } catch (err) {
      if (err instanceof ApiError && err.code === "pin_needed") return findPin();
      toast((err as Error).message, "err");
    }
  });

  const custom = !LABELS.some(([l]) => l === label);
  const hint =
    lookup === "busy" ? "Finding the address of this place…"
    : lookup === "none" ? "We couldn't find the PIN code of this place. Please type it."
    : lookup === "done" ? "Green boxes are from the map, please check"
    : address && !address.line1 ? "Add your house number to finish this address"
    : "Search or place the pin, we fill in PIN code and city";
  const gpsButton = (
    <button type="button" onClick={gps} disabled={locating} className="flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-4 text-[13.5px] font-semibold text-brand-700 shadow-[0_3px_12px_rgb(0_0_0/0.18)] active:scale-95">
      {locating ? <Loader2 className="size-[17px] animate-spin" aria-hidden /> : <Crosshair className="size-[17px]" aria-hidden />} Use my location
    </button>
  );
  const title = address ? "Edit address" : "Add address";

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 md:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <form ref={form} onSubmit={save} noValidate className="sheet-enter relative h-[100dvh] w-full overflow-y-auto bg-white md:flex md:h-[min(700px,100%)] md:max-w-[940px] md:overflow-hidden md:rounded-[22px]">
        <div className="relative isolate h-[250px] shrink-0 md:h-auto md:w-[420px]">
          <Map className="h-full rounded-none! border-0! max-md:[&_.leaflet-bottom]:mb-6 max-md:[&_.leaflet-control-zoom]:hidden md:[&_.leaflet-control-zoom]:mb-4!" zoomPosition="bottomleft" points={points} onPick={(p) => void pick(p)} />
          <button type="button" onClick={onBack ?? onClose} aria-label="Back" className="absolute left-3.5 top-3.5 z-[2] grid size-11 place-items-center rounded-full bg-white shadow-[0_3px_14px_rgb(0_0_0/0.18)] md:hidden"><ArrowLeft className="size-5" /></button>
          <div className="absolute bottom-[52px] right-3.5 z-[2] md:bottom-5 md:left-1/2 md:right-auto md:-translate-x-1/2">{gpsButton}</div>
        </div>
        <PlaceSearch onChoose={chooseFound} className="absolute left-[68px] right-3.5 top-3.5 z-[4] md:left-4 md:right-auto md:top-4 md:w-[388px]" />

        <div className="relative z-[1] flex min-w-0 flex-col rounded-t-[26px] bg-white max-md:-mt-6 max-md:min-h-[calc(100dvh-226px)] md:flex-1 md:overflow-y-auto md:rounded-none">
          <div className="flex-1 space-y-2.5 px-4 pb-4 pt-5 md:px-[26px] md:pt-6">
            <div className="flex items-start justify-between gap-3 pb-1.5">
              <div className="flex items-start gap-3">
                {onBack && <button type="button" onClick={onBack} aria-label="Back to locations" className="grid size-9 shrink-0 place-items-center rounded-full bg-bg-2 hover:bg-line max-md:hidden"><ArrowLeft className="size-[18px]" /></button>}
                <div>
                  <h2 className="text-[21px] font-bold leading-tight tracking-tight">{title}</h2>
                  <p className={cn("mt-1 text-[13.5px] leading-snug", lookup === "none" ? "font-medium text-warn" : "text-ink-3")} role="status">{hint}</p>
                </div>
              </div>
              <button type="button" onClick={onClose} aria-label="Close" className="grid size-9 shrink-0 place-items-center rounded-full bg-bg-2 hover:bg-line"><X className="size-[18px]" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <FloatField label="Full name" error={err("recipientName")} {...register("recipientName")} autoComplete="name" />
              <FloatField label="Mobile" error={err("phone")} {...register("phone")} inputMode="tel" autoComplete="tel" />
            </div>
            <FloatField label="House / flat, building" error={err("line1")} {...register("line1")} autoComplete="address-line1" />
            <FloatField label="Area (optional)" auto={!!fromMap.area && watch("line2") === fromMap.area} {...register("line2")} autoComplete="address-line2" />
            <div className="grid grid-cols-2 gap-2.5">
              <FloatField label="PIN code" error={err("pincode")} auto={!!fromMap.pincode && pincode === fromMap.pincode} {...register("pincode")} inputMode="numeric" maxLength={6} autoComplete="postal-code" />
              <FloatField label="City" error={err("city")} auto={!!fromMap.city && watch("city") === fromMap.city} {...register("city")} autoComplete="address-level2" />
            </div>
            {pin && (
              <p className={cn("flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-[13.5px] font-semibold", pin.deliverable ? "bg-brand-50 text-brand-700" : "bg-danger-bg text-danger")} role="status">
                {pin.deliverable ? <CheckCircle2 className="size-[17px] shrink-0" aria-hidden /> : <XCircle className="size-[17px] shrink-0" aria-hidden />} {pin.text}
              </p>
            )}
            {pinCheck && (
              <p className="flex items-start gap-2 rounded-xl bg-warn-bg px-3.5 py-2.5 text-[13.5px] font-semibold leading-snug text-warn" role="alert">
                {pinCheck.busy ? <Loader2 className="mt-px size-[17px] shrink-0 animate-spin" aria-hidden /> : <MapPin className="mt-px size-[17px] shrink-0" aria-hidden />}
                {pinCheck.busy ? "Finding your place on the map…" : pinCheck.found ? `We moved the pin to ${pinCheck.found}. Drag it to your house, then save.` : "Drag the map pin to your house, so that the delivery partner finds you."}
              </p>
            )}
            <FloatField label="Landmark (optional)" {...register("landmark")} />
            <div role="group" aria-label="Save as" className="grid grid-cols-4 gap-2 pt-1">
              {([...LABELS, ["Other", MapPin]] as const).map(([l, Icon]) => {
                const on = l === "Other" ? custom : label === l;
                return (
                  <button key={l} type="button" aria-pressed={on} onClick={() => !on && setValue("label", l === "Other" ? "" : l)} className={cn("flex h-[46px] items-center justify-center gap-1.5 rounded-[14px] border-[1.5px] text-sm font-semibold transition-colors", on ? "border-brand-600 bg-brand-50 text-brand-700" : "border-line text-ink-2 hover:border-brand-500")}>
                    <Icon className="size-[17px] max-[359px]:hidden" aria-hidden /> {l}
                  </button>
                );
              })}
            </div>
            {custom && <FloatField label="Name this address, for example Gym" {...register("label")} maxLength={40} />}
          </div>
          <div className="pb-safe sticky bottom-0 z-[2] bg-white px-4 pt-3 shadow-[0_-8px_16px_rgb(255_255_255/0.9)] md:px-[26px]">
            <Button className="mb-3 h-[52px] w-full rounded-[14px] text-base font-bold md:mb-6" loading={formState.isSubmitting} disabled={lookup === "busy" || pinCheck?.busy || (!!pin && !pin.deliverable)}>{address ? "Update address" : "Save address"}</Button>
          </div>
        </div>
      </form>
    </div>,
    document.body,
  );
}
