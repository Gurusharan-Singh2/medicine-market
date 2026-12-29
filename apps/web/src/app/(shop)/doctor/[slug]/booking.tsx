"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Button, Card, Field, Input, LinkButton } from "@/components/ui";
import type { Picked } from "@/lib/login-reason";
import { cn } from "@/lib/utils";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const days = () => Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + i * 86400000)));

export function AppointmentBooking({ picked, doctorId, loggedIn, phone: p0, name: n0 }: { picked: Picked; doctorId: number; loggedIn: boolean; phone: string; name: string }) {
  const router = useRouter();
  const path = usePathname();
  const toast = useToast();
  const ds = days();
  const [date, setDate] = useState(picked.date && ds.includes(picked.date) ? picked.date : ds[1]!);
  const [slots, setSlots] = useState<{ time: string; available: boolean }[]>([]);
  const [time, setTime] = useState("");
  const [name, setName] = useState(n0);
  const [phone, setPhone] = useState(p0);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const wanted = useRef(picked.time); // chosen before the login
  useEffect(() => {
    setTime("");
    void api<{ slots: typeof slots }>(`/api/v1/doctors/slots?doctorId=${doctorId}&date=${date}`).then((r) => {
      setSlots(r.slots);
      const t = wanted.current;
      wanted.current = undefined;
      if (!t) return;
      if (r.slots.some((s) => s.time === t && s.available)) setTime(t);
      else toast("The time you chose is no longer free. Please pick another.", "err");
    }).catch(() => setSlots([]));
  }, [doctorId, date]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Card id="book" className="scroll-mt-32 space-y-3 p-4 md:sticky md:top-32 md:self-start">
      <h2 className="font-bold">Book clinic appointment</h2>
      <div className="no-scrollbar flex gap-2 overflow-x-auto">
        {ds.map((d) => <button key={d} onClick={() => setDate(d)} className={cn("shrink-0 rounded-xl border px-3 py-2 text-xs font-semibold", date === d ? "border-info bg-info-bg" : "border-line")}>{new Date(`${d}T12:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric" })}</button>)}
      </div>
      {slots.length ? (
        <div className="grid grid-cols-4 gap-2">{slots.map((s) => <button key={s.time} disabled={!s.available} onClick={() => setTime(s.time)} className={cn("rounded-lg border py-1.5 text-xs font-semibold disabled:opacity-30", time === s.time ? "border-info bg-info-bg" : "border-line")}>{s.time}</button>)}</div>
      ) : (
        <p className="text-sm text-ink-3">No slots on this day.</p>
      )}
      {!loggedIn ? (
        <LinkButton href={`/login?next=${encodeURIComponent(`${path}?${new URLSearchParams({ date, ...(time && { time }) })}#book`)}`} className="w-full">Sign in to book</LinkButton>
      ) : (
        <>
          <Field label="Patient name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Mobile"><Input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" /></Field>
          <Field label="Reason for visit (optional)"><Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} /></Field>
          <Button
            className="w-full bg-info hover:bg-info"
            size="lg"
            loading={busy}
            disabled={!time || !name || !phone}
            onClick={async () => {
              setBusy(true);
              try {
                await api("/api/v1/doctors/appointments", { body: { doctorId, date, time, patientName: name, patientPhone: phone, reason: reason || undefined } });
                toast("Appointment requested. The clinic will confirm shortly.");
                router.push("/account/appointments");
              } catch (e) {
                toast((e as Error).message, "err");
                setBusy(false);
              }
            }}
          >
            Request appointment
          </Button>
        </>
      )}
    </Card>
  );
}
