"use client";
import { api } from "@/components/client/fetcher";
import { Button, Card, Field, Input, Select } from "@/components/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { partnerRegistrationSchema } from "@medical/validation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

export function PartnerRegisterForm() {
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<z.input<typeof partnerRegistrationSchema>>({ resolver: zodResolver(partnerRegistrationSchema), defaultValues: { vehicleType: "motorcycle" } });
  const e = formState.errors;
  if (done) return <Card className="p-6 text-center"><h2 className="font-bold">Application received</h2><p className="text-sm text-ink-3">We&apos;ll verify your documents and notify you. Sign in with your email and password to check status.</p></Card>;
  return (
    <form className="space-y-4" onSubmit={handleSubmit(async (v) => { setErr(null); try { await api("/api/v1/delivery/register", { body: v }); setDone(true); } catch (x) { setErr((x as Error).message); } })}>
      {err && <p className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger">{err}</p>}
      <Card className="space-y-4 p-4 sm:p-6">
        <h2 className="text-lg font-bold">About you</h2>
        <Field label="Full name" error={e.name?.message}><Input {...register("name")} /></Field>
        <div className="grid gap-4 min-[420px]:grid-cols-2">
          <Field label="Mobile" error={e.phone?.message}><Input {...register("phone")} inputMode="tel" /></Field>
          <Field label="Email" error={e.email?.message}><Input {...register("email")} type="email" /></Field>
        </div>
        <Field label="Password" error={e.password?.message}><Input {...register("password")} type="password" autoComplete="new-password" /></Field>
      </Card>
      <Card className="space-y-4 p-4 sm:p-6">
        <h2 className="text-lg font-bold">Your vehicle</h2>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Vehicle"><Select {...register("vehicleType")}><option value="motorcycle">Motorcycle</option><option value="scooter">Scooter</option><option value="ev">Electric scooter</option><option value="bicycle">Bicycle</option></Select></Field>
          <Field label="Vehicle number"><Input {...register("vehicleNo")} /></Field>
        </div>
        <Field label="Driving licence number (if motorised)"><Input {...register("drivingLicenceNo")} /></Field>
        </Card>
      <Card className="space-y-4 p-4 sm:p-6">
        <h2 className="text-lg font-bold">Payouts and emergency</h2>
        <Field label="UPI ID or bank account for payouts" error={e.upiOrAccount?.message} hint="Stored encrypted"><Input {...register("upiOrAccount")} /></Field>
        <Field label="Emergency contact (name & number)" error={e.emergencyContact?.message}><Input {...register("emergencyContact")} /></Field>
      </Card>
      <Button size="lg" className="h-14 w-full rounded-2xl! text-lg!" loading={formState.isSubmitting}>Apply</Button>
    </form>
  );
}
