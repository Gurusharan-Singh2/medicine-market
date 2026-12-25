"use client";
import { api } from "@/components/client/fetcher";
import { Map } from "@/components/client/map";
import { useToast } from "@/components/client/toast";
import { Button, Field, Input } from "@/components/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { addressSchema } from "@medical/validation";
import { CheckCircle2, Crosshair, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

type Form = z.input<typeof addressSchema>;

export interface EditableAddress { id: number; label: string; recipientName: string; phone: string; line1: string; line2: string | null; landmark: string | null; city: string; pincode: string; lat: number; lng: number; isDefault: boolean }

export function AddressForm({ initial, address, onSaved }: { initial?: { lat: number; lng: number }; address?: EditableAddress; onSaved: (id: number) => void }) {
  const toast = useToast();
  const { register, handleSubmit, setValue, getValues, watch, formState } = useForm<Form>({
    resolver: zodResolver(addressSchema),
    defaultValues: address ? { ...address, line2: address.line2 ?? "", landmark: address.landmark ?? "" } : { label: "Home", city: "Lucknow", lat: initial?.lat ?? 26.8467, lng: initial?.lng ?? 80.9462, isDefault: true },
  });
  const lat = Number(watch("lat"));
  const lng = Number(watch("lng"));
  const pincode = String(watch("pincode") ?? "").trim();
  const e = formState.errors;
  const [pin, setPin] = useState<{ code: string; deliverable: boolean; text: string } | null>(null);

  // Live PIN code check: delivery (and saving an address) is allowed only for PIN codes we serve.
  useEffect(() => {
    if (!/^\d{6}$/.test(pincode)) return setPin(null);
    let alive = true;
    void api<{ deliverable: boolean; areaName?: string; city?: string; lat?: number; lng?: number; reason?: string }>(`/api/v1/location/pincode?code=${pincode}`)
      .then((r) => {
        if (!alive) return;
        setPin({ code: pincode, deliverable: r.deliverable, text: r.deliverable ? `We deliver to ${r.areaName}, ${r.city}` : (r.reason ?? "We don't deliver to this PIN code yet") });
        // Move the map pin into the PIN code area when it is far away (the customer can still fine-tune it).
        if (r.deliverable && r.lat && r.lng && Math.hypot(r.lat - Number(getValues("lat")), r.lng - Number(getValues("lng"))) > 0.05) {
          setValue("lat", r.lat);
          setValue("lng", r.lng);
        }
      })
      .catch(() => alive && setPin(null));
    return () => {
      alive = false;
    };
  }, [pincode]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <form
      className="space-y-3"
      onSubmit={handleSubmit(async (v) => {
        if (pin && pin.code === v.pincode && !pin.deliverable) return toast(pin.text, "err");
        try {
          const r = address
            ? { id: address.id, ...(await api<{ serviceability: { serviceable: boolean; reason?: string } }>(`/api/v1/addresses?id=${address.id}`, { method: "PUT", body: v })) }
            : await api<{ id: number; serviceability: { serviceable: boolean; reason?: string } }>("/api/v1/addresses", { body: v });
          if (!r.serviceability.serviceable) toast(r.serviceability.reason ?? "This address is outside our delivery area", "err");
          onSaved(r.id);
        } catch (err) {
          toast((err as Error).message, "err");
        }
      })}
    >
      <div>
        <div className="mb-1 flex items-center justify-between text-xs text-ink-3">
          <span>Tap the map to place the pin at your door</span>
          <button
            type="button"
            className="flex items-center gap-1 font-semibold text-brand-600"
            onClick={() =>
              navigator.geolocation?.getCurrentPosition(
                (p) => {
                  setValue("lat", p.coords.latitude);
                  setValue("lng", p.coords.longitude);
                },
                () => toast("Location permission denied", "err"),
              )
            }
          >
            <Crosshair className="size-3.5" /> Use GPS
          </button>
        </div>
        <Map className="h-48" points={[{ lat, lng, kind: "home", label: "Delivery pin" }]} onPick={(p) => { setValue("lat", p.lat); setValue("lng", p.lng); }} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Full name" error={e.recipientName?.message}><Input {...register("recipientName")} autoComplete="name" /></Field>
        <Field label="Mobile" error={e.phone?.message}><Input {...register("phone")} inputMode="tel" autoComplete="tel" /></Field>
      </div>
      <Field label="House / flat, building, street" error={e.line1?.message}><Input {...register("line1")} autoComplete="address-line1" /></Field>
      <Field label="Area / locality (optional)"><Input {...register("line2")} autoComplete="address-line2" /></Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Landmark" className="col-span-1"><Input {...register("landmark")} /></Field>
        <Field label="City" error={e.city?.message}><Input {...register("city")} /></Field>
        <Field label="PIN code" error={e.pincode?.message}><Input {...register("pincode")} inputMode="numeric" maxLength={6} /></Field>
      </div>
      {pin && (
        <p className={`-mt-1 flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium ${pin.deliverable ? "bg-brand-50 text-brand-700" : "bg-danger-bg text-danger"}`} role="status">
          {pin.deliverable ? <CheckCircle2 className="size-4 shrink-0" /> : <XCircle className="size-4 shrink-0" />} {pin.text}
        </p>
      )}
      <div className="space-y-1">
        <span className="text-[13px] font-medium text-ink-2">Save as</span>
        <div className="flex flex-wrap gap-2">
          {["Home", "Work", "Family", "Other"].map((l) => (
            <button key={l} type="button" onClick={() => setValue("label", l)} className={`rounded-full border px-3 py-1 text-sm ${watch("label") === l ? "border-brand-600 bg-brand-50 font-semibold text-brand-700" : "border-line"}`}>{l}</button>
          ))}
          <Input className="h-8 w-32" {...register("label")} placeholder="Custom" />
        </div>
      </div>
      <Button className="w-full" loading={formState.isSubmitting} disabled={!!pin && !pin.deliverable}>{address ? "Update address" : "Save address"}</Button>
    </form>
  );
}
