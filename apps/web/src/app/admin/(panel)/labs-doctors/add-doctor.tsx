"use client";
import { api } from "@/components/client/fetcher";
import { Sheet } from "@/components/client/sheet";
import { Button, Field, Input, Select } from "@/components/ui";
import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";

interface Option { id: number; name: string }

/** Adds a doctor with an own login. The password is made here and shown once. */
export function AddDoctor({ specializations, cities }: { specializations: Option[]; cities: Option[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [login, setLogin] = useState<{ email: string; password: string } | null>(null);
  const close = useCallback(() => { setOpen(false); setLogin(null); setError(""); }, []);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    setError("");
    try {
      setLogin(await api("/api/v1/admin/actions", { body: { action: "doctor.add", ...f, specializationId: Number(f.specializationId), cityId: Number(f.cityId), experienceYears: Number(f.experienceYears), fee: Number(f.fee) } }));
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>Add doctor</Button>
      <Sheet open={open} onClose={close} title={login ? "Doctor added" : "Add doctor"} wide>
        {login ? (
          <div className="space-y-3 text-sm">
            <p>Give these to the doctor. The password is shown only now.</p>
            <div className="rounded-xl bg-bg-2 p-3">Login page: <b>/doctor/login</b><br />Email: <b>{login.email}</b><br />Password: <b className="select-all font-mono">{login.password}</b></div>
            <p>Next: compare the registration number with the medical council register, then press <b>Verify &amp; publish</b>. For phone calls also press <b>Allow calls</b>.</p>
            <Button onClick={close}>Done</Button>
          </div>
        ) : (
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name"><Input name="name" required minLength={3} maxLength={120} placeholder="Dr. Full Name" /></Field>
              <Field label="Speciality"><Select name="specializationId" required>{specializations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
              <Field label="Qualifications"><Input name="qualifications" required maxLength={200} placeholder="MBBS, MD" /></Field>
              <Field label="Medical registration number" hint="With the council, for example UPMC 12345. It is printed on prescriptions."><Input name="registrationNo" required minLength={3} maxLength={60} /></Field>
              <Field label="Experience (years)"><Input name="experienceYears" type="number" min={0} max={70} required /></Field>
              <Field label="Visit fee (₹)"><Input name="fee" type="number" min={0} max={100000} required /></Field>
              <Field label="Clinic name"><Input name="clinicName" required maxLength={160} /></Field>
              <Field label="City"><Select name="cityId" required>{cities.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
              <Field label="Clinic address" className="sm:col-span-2"><Input name="clinicAddress" required maxLength={255} /></Field>
              <Field label="Phone" hint="Printed on prescriptions"><Input name="phone" required inputMode="numeric" maxLength={13} /></Field>
              <Field label="Languages"><Input name="languages" required maxLength={160} defaultValue="Hindi, English" /></Field>
              <Field label="Email for the login" className="sm:col-span-2"><Input name="email" type="email" required maxLength={190} /></Field>
            </div>
            {error && <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>}
            <div className="flex gap-2"><Button loading={busy}>Add doctor</Button><Button type="button" variant="ghost" onClick={close}>Cancel</Button></div>
          </form>
        )}
      </Sheet>
    </>
  );
}
