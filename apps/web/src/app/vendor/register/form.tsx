"use client";
import { HOME_CITY } from "@/lib/home-city";
import { api } from "@/components/client/fetcher";
import { Map } from "@/components/client/map";
import { Button, Card, Field, Input, Select } from "@/components/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { vendorRegistrationSchema } from "@medical/validation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

type F = z.input<typeof vendorRegistrationSchema>;

export function VendorRegisterForm() {
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { register, handleSubmit, setValue, watch, formState } = useForm<F>({ resolver: zodResolver(vendorRegistrationSchema), defaultValues: { lat: HOME_CITY.lat, lng: HOME_CITY.lng, licenceType: "retail", openTime: "08:00", closeTime: "22:00", serviceRadiusKm: 5 } });
  const e = formState.errors;
  if (done) return <Card className="p-6 text-center"><h2 className="text-lg font-bold">Application received</h2><p className="mt-1 text-sm text-ink-3">Our team will verify your documents. You can sign in with your email and password to upload KYC documents and track status.</p></Card>;
  return (
    <form className="space-y-4" onSubmit={handleSubmit(async (v) => { setErr(null); try { await api("/api/v1/vendor/register", { body: v }); setDone(true); } catch (x) { setErr((x as Error).message); } })}>
      {err && <p className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger">{err}</p>}
      <Card className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
        <h2 className="text-lg font-bold sm:col-span-2">Your business</h2>
        <Field label="Business name" error={e.businessName?.message}><Input {...register("businessName")} /></Field>
        <Field label="Owner name" error={e.ownerName?.message}><Input {...register("ownerName")} /></Field>
        <Field label="Mobile" error={e.phone?.message}><Input {...register("phone")} inputMode="tel" /></Field>
        <Field label="Email" error={e.email?.message}><Input {...register("email")} type="email" /></Field>
        <Field label="Password" error={e.password?.message}><Input {...register("password")} type="password" autoComplete="new-password" /></Field>
        <Field label="GSTIN (if applicable)" error={e.gstin?.message}><Input {...register("gstin")} /></Field>
      </Card>
      <Card className="space-y-4 p-4 sm:p-6">
        <h2 className="text-lg font-bold">Shop address and hours</h2>
        <Field label="Business address" error={e.address?.message}><Input {...register("address")} /></Field>
        <p className="text-sm text-ink-3">Tap the map where your shop is.</p>
        <Map className="h-60" points={[{ lat: Number(watch("lat")), lng: Number(watch("lng")), kind: "store" }]} onPick={(p) => { setValue("lat", p.lat); setValue("lng", p.lng); }} />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Field label="Opens"><Input type="time" {...register("openTime")} /></Field>
          <Field label="Closes"><Input type="time" {...register("closeTime")} /></Field>
          <Field label="Delivery radius (km)" error={e.serviceRadiusKm?.message}><Input {...register("serviceRadiusKm")} inputMode="decimal" /></Field>
        </div>
      </Card>
      <Card className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
        <h2 className="text-lg font-bold sm:col-span-2">Licence and pharmacist</h2>
        <Field label="Licence type" hint="Wholesale licences cannot serve consumer orders."><Select {...register("licenceType")}><option value="retail">Retail (Form 20/21)</option><option value="wholesale">Wholesale (Form 20B/21B)</option></Select></Field>
        <Field label="Drug licence number" error={e.drugLicenceNo?.message}><Input {...register("drugLicenceNo")} /></Field>
        <Field label="Licence valid until" error={e.licenceValidTo?.message}><Input type="date" {...register("licenceValidTo")} /></Field>
        <Field label="Registered pharmacist name"><Input {...register("pharmacistName")} /></Field>
        <Field label="Pharmacist registration no."><Input {...register("pharmacistRegNo")} /></Field>
      </Card>
      <Card className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
        <h2 className="text-lg font-bold sm:col-span-2">Bank account</h2>
        <Field label="Bank account number" error={e.bankAccount?.message} hint="Stored encrypted"><Input {...register("bankAccount")} inputMode="numeric" /></Field>
        <Field label="IFSC" error={e.ifsc?.message}><Input {...register("ifsc")} /></Field>
      </Card>
      <Button size="lg" className="h-14 w-full rounded-2xl! text-lg!" loading={formState.isSubmitting}>Submit for verification</Button>
    </form>
  );
}
