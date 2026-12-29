"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Button, Card, Field, Input, LinkButton, Select } from "@/components/ui";
import type { Picked } from "@/lib/login-reason";
import { cn, inr } from "@/lib/utils";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

interface Lab { id: number; name: string; accreditation: string | null; price: string; homeCollection: boolean; distanceKm: number | null; rating: string }

const nextDays = () => Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + i * 86400000)));

export function LabBooking({ picked, test, labs, loggedIn, addresses }: { picked: Picked; test: { id: number; name: string }; labs: Lab[]; loggedIn: boolean; addresses: { id: number; text: string }[] }) {
  const router = useRouter();
  const toast = useToast();
  const [labId, setLabId] = useState((labs.find((l) => l.id === picked.lab) ?? labs[0])?.id ?? 0);
  const lab = labs.find((l) => l.id === labId);
  const [mode, setMode] = useState<"home" | "visit">(lab?.homeCollection && picked.mode !== "visit" ? "home" : "visit");
  const days = nextDays();
  const [date, setDate] = useState(picked.date && days.includes(picked.date) ? picked.date : days[1]!);
  const [slots, setSlots] = useState<{ time: string; available: boolean }[]>([]);
  const [time, setTime] = useState("");
  const [patient, setPatient] = useState({ name: "", age: "", gender: "female" });
  const [addressId, setAddressId] = useState<number | null>(addresses[0]?.id ?? null);
  const [pay, setPay] = useState<"upi" | "cod">("upi");
  const [busy, setBusy] = useState(false);
  const path = usePathname();
  const wanted = useRef(picked.time); // chosen before the login

  useEffect(() => {
    if (!labId) return;
    setTime("");
    void api<{ slots: typeof slots }>(`/api/v1/labs/slots?labId=${labId}&date=${date}`).then((r) => {
      setSlots(r.slots);
      const t = wanted.current;
      wanted.current = undefined;
      if (!t) return;
      if (r.slots.some((s) => s.time === t && s.available)) setTime(t);
      else toast("The time you chose is no longer free. Please pick another.", "err");
    }).catch(() => setSlots([]));
  }, [labId, date]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!labs.length) return <Card className="p-4 text-sm">No partner lab offers this test right now.</Card>;
  return (
    <Card id="book" className="scroll-mt-32 space-y-4 p-4 md:sticky md:top-32 md:self-start">
      <h2 className="font-bold">Compare labs & book</h2>
      <div className="space-y-2">
        {labs.map((l) => (
          <label key={l.id} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm", labId === l.id ? "border-teal-500 bg-teal-50" : "border-line")}>
            <input type="radio" checked={labId === l.id} onChange={() => { setLabId(l.id); if (!l.homeCollection) setMode("visit"); }} className="accent-[var(--teal-500)]" />
            <span className="flex-1"><b>{l.name}</b><span className="block text-xs text-ink-3">{l.accreditation ?? "Accreditation pending"} · ★ {l.rating}{l.distanceKm !== null ? ` · ${l.distanceKm} km` : ""}{l.homeCollection ? " · home collection" : ""}</span></span>
            <b>{inr(l.price)}</b>
          </label>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 text-sm font-semibold">
        <button disabled={!lab?.homeCollection} onClick={() => setMode("home")} className={cn("rounded-xl border py-2 disabled:opacity-40", mode === "home" ? "border-teal-500 bg-teal-50" : "border-line")}>Home collection</button>
        <button onClick={() => setMode("visit")} className={cn("rounded-xl border py-2", mode === "visit" ? "border-teal-500 bg-teal-50" : "border-line")}>Visit lab</button>
      </div>
      <div>
        <div className="no-scrollbar mb-2 flex gap-2 overflow-x-auto">
          {days.map((d) => (
            <button key={d} onClick={() => setDate(d)} className={cn("shrink-0 rounded-xl border px-3 py-2 text-xs font-semibold", date === d ? "border-teal-500 bg-teal-50" : "border-line")}>{new Date(`${d}T12:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</button>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-2">
          {slots.map((s) => (
            <button key={s.time} disabled={!s.available} onClick={() => setTime(s.time)} className={cn("rounded-lg border py-1.5 text-xs font-semibold disabled:opacity-30", time === s.time ? "border-teal-500 bg-teal-50" : "border-line")}>{s.time}</button>
          ))}
        </div>
      </div>
      {!loggedIn ? (
        <LinkButton href={`/login?next=${encodeURIComponent(`${path}?${new URLSearchParams({ lab: String(labId), mode, date, ...(time && { time }) })}#book`)}`} variant="teal" className="w-full">Sign in to book</LinkButton>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Patient name" className="col-span-3"><Input value={patient.name} onChange={(e) => setPatient({ ...patient, name: e.target.value })} /></Field>
            <Field label="Age"><Input inputMode="numeric" value={patient.age} onChange={(e) => setPatient({ ...patient, age: e.target.value.replace(/\D/g, "") })} /></Field>
            <Field label="Gender" className="col-span-2"><Select value={patient.gender} onChange={(e) => setPatient({ ...patient, gender: e.target.value })}><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></Select></Field>
          </div>
          {mode === "home" && (
            <Field label="Collection address" hint={addresses.length ? undefined : "Add an address in your account first"}>
              <Select value={addressId ?? ""} onChange={(e) => setAddressId(Number(e.target.value))}>{addresses.map((a) => <option key={a.id} value={a.id}>{a.text}</option>)}</Select>
            </Field>
          )}
          <Field label="Payment"><Select value={pay} onChange={(e) => setPay(e.target.value as "upi" | "cod")}><option value="upi">Pay online (sandbox)</option><option value="cod">Pay at collection / lab</option></Select></Field>
          <Button
            variant="teal"
            className="w-full"
            size="lg"
            loading={busy}
            disabled={!time || !patient.name || !patient.age}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await api<{ code: string; payUrl?: string }>("/api/v1/labs/bookings", { body: { labId, testId: test.id, patientName: patient.name, patientAge: Number(patient.age), patientGender: patient.gender, mode, slotDate: date, slotTime: time, addressId: mode === "home" ? addressId : null, paymentMethod: pay } });
                router.push(r.payUrl ?? `/account/lab-bookings?booked=${r.code}`);
              } catch (e) {
                toast((e as Error).message, "err");
                setBusy(false);
              }
            }}
          >
            Book {lab ? inr(lab.price) : ""}
          </Button>
        </>
      )}
    </Card>
  );
}
