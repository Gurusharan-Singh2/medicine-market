"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { PushBanner } from "@/components/portal/push-banner";
import { Button, Card, Field, Input, Select, Skeleton, Textarea } from "@/components/ui";
import { fmtDate } from "@/lib/utils";
import { Phone, PhoneMissed } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";

interface Call { id: number; code: string; mine: boolean; since: string; attempts: number; medicines: { name: string; pack: string; qty: number }[]; others: string[]; phone: string | null; patientName: string | null; city: string }
interface Data { allowed: boolean; online: boolean; registration: string; calls: Call[]; done: { id: number; prescriptionId: number; patientName: string | null; issuedAt: string; code: string }[] }

const URL = "/api/v1/doctor/calls";
const waited = (since: string) => { const m = Math.max(0, Math.round((Date.now() - new Date(since).getTime()) / 60000)); return m < 1 ? "just now" : `${m} min`; };

/** Customers who ordered without a prescription. The doctor takes a call, phones the patient and writes the prescription. */
export function CallList({ pushKey }: { pushKey: string | null }) {
  const toast = useToast();
  const [d, setD] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api<Data>(URL).then(setD).catch(() => {}), []);
  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 10_000);
    return () => clearInterval(t);
  }, [load]);
  async function act(body: Record<string, unknown>, done?: string) {
    setBusy(true);
    try {
      await api(URL, { body });
      if (done) toast(done);
      return true;
    } catch (e) {
      toast((e as Error).message, "err");
      return false;
    } finally {
      await load();
      setBusy(false);
    }
  }
  if (!d) return <Skeleton className="h-72" />;
  const mine = d.calls.find((c) => c.mine);
  const waiting = d.calls.filter((c) => !c.mine);
  if (!d.allowed) return <Card className="p-5"><h1 className="mb-1 text-xl font-bold">Calls</h1><p className="text-sm text-ink-2">Calls are not switched on for your profile. The admin can allow them after checking your registration.</p></Card>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-xl font-bold">Calls</h1><p className="text-sm text-ink-3">{d.online ? "Customers can ask for a call now." : "You are not taking calls. Customers don't see the option."}</p></div>
        <Button variant={d.online ? "outline" : "primary"} loading={busy} onClick={() => void act({ action: "online", online: !d.online }, d.online ? "You take no new calls" : "You are ready for calls")}>{d.online ? "Stop taking calls" : "Start taking calls"}</Button>
      </div>
      <PushBanner publicKey={pushKey} />
      {mine && <Consultation key={mine.id} call={mine} registration={d.registration} busy={busy} act={act} />}
      <section className="space-y-3">
        <h2 className="font-bold">Waiting ({waiting.length})</h2>
        {!waiting.length && <Card className="p-5 text-sm text-ink-3">Nobody is waiting. New calls appear here by themselves.</Card>}
        {waiting.map((c) => (
          <Card key={c.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1 basis-60 text-sm"><b className="text-base">{c.medicines.map((m) => m.name).join(", ")}</b><span className="block text-ink-3">{[c.city, `waiting ${waited(c.since)}`, c.attempts ? `not reached ${c.attempts} ${c.attempts > 1 ? "times" : "time"}` : ""].filter(Boolean).join(" · ")}</span></div>
            <Button disabled={!!mine || busy} onClick={() => void act({ action: "take", id: c.id })}><Phone className="size-4" aria-hidden /> Take call</Button>
          </Card>
        ))}
        {mine && waiting.length > 0 && <p className="text-xs text-ink-3">Finish your current call to take the next one.</p>}
      </section>
      {d.done.length > 0 && (
        <section><h2 className="mb-2 font-bold">Prescriptions you wrote</h2>
          <Card className="divide-y divide-line px-4">{d.done.map((x) => <div key={x.id} className="flex items-center justify-between gap-3 py-3 text-sm"><span><b>{x.patientName}</b><span className="block text-xs text-ink-3">#{x.code} · {fmtDate(x.issuedAt)}</span></span><a className="font-semibold text-info" href={`/api/v1/files/prescription/${x.prescriptionId}?portal=doctor`} target="_blank">Open</a></div>)}</Card>
        </section>
      )}
    </div>
  );
}

function Consultation({ call, registration, busy, act }: { call: Call; registration: string; busy: boolean; act: (b: Record<string, unknown>, done?: string) => Promise<boolean> }) {
  const [f, setF] = useState({ patientName: call.patientName ?? "", patientAge: "", patientSex: "", complaint: "", diagnosis: "", advice: "" });
  const [meds, setMeds] = useState(call.medicines.map(() => ({ dose: "", days: "" })));
  const [confirmed, setConfirmed] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const set = (x: Partial<typeof f>) => setF((c) => ({ ...c, ...x }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void act({ action: "issue", id: call.id, ...f, patientAge: Number(f.patientAge), medicines: meds.map((m) => ({ dose: m.dose, days: Number(m.days) })), confirmed }, "Prescription issued. The order goes to the pharmacy");
  };
  return (
    <Card className="space-y-4 border-info p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-bold">{call.patientName || "Patient"}</h2><p className="text-sm text-ink-3">Order #{call.code} · {call.phone}</p></div>
        <div className="flex flex-wrap gap-2">
          <a href={`tel:${call.phone}`} className="flex h-11 items-center gap-2 rounded-xl bg-info px-5 font-bold text-white"><Phone className="size-5" aria-hidden /> Call {call.phone}</a>
          <Button variant="outline" disabled={busy} onClick={() => void act({ action: "no_answer", id: call.id }, "Back in the list. The customer gets a message")}><PhoneMissed className="size-4" aria-hidden /> No answer</Button>
        </div>
      </div>
      <p className="rounded-xl bg-bg-2 p-3 text-sm text-ink-2">Say your name, qualification and registration number ({registration}) first. Ask about allergies, other medicines, pregnancy and illnesses. If a phone call is not enough to prescribe, decline and ask the patient to see a doctor.</p>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_100px_140px]">
          <Field label="Patient name"><Input required maxLength={120} value={f.patientName} onChange={(e) => set({ patientName: e.target.value })} /></Field>
          <Field label="Age"><Input required type="number" min={0} max={120} inputMode="numeric" value={f.patientAge} onChange={(e) => set({ patientAge: e.target.value })} /></Field>
          <Field label="Sex"><Select required value={f.patientSex} onChange={(e) => set({ patientSex: e.target.value })}><option value="" disabled>Choose</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></Select></Field>
          <Field label="Complaint" className="sm:col-span-3"><Input required maxLength={500} value={f.complaint} onChange={(e) => set({ complaint: e.target.value })} /></Field>
          <Field label="Diagnosis" className="sm:col-span-3"><Input required maxLength={500} value={f.diagnosis} onChange={(e) => set({ diagnosis: e.target.value })} /></Field>
        </div>
        <fieldset className="space-y-2"><legend className="mb-1 text-sm font-bold">Medicines in this order</legend>
          {call.medicines.map((m, i) => (
            <div key={i} className="grid grid-cols-[1fr_90px] gap-3 rounded-xl bg-bg-2 p-3 sm:grid-cols-[1.2fr_1.4fr_90px]">
              <div className="col-span-2 text-sm sm:col-span-1 sm:pt-6"><b>{m.name}</b><span className="block text-xs text-ink-3">{m.pack} × {m.qty}</span></div>
              <Field label="Dose"><Input required maxLength={160} placeholder="1 tablet after food, twice a day" aria-label={`Dose of ${m.name}`} value={meds[i]!.dose} onChange={(e) => setMeds(meds.map((x, k) => (k === i ? { ...x, dose: e.target.value } : x)))} /></Field>
              <Field label="Days"><Input required type="number" min={1} max={180} inputMode="numeric" aria-label={`Days for ${m.name}`} value={meds[i]!.days} onChange={(e) => setMeds(meds.map((x, k) => (k === i ? { ...x, days: e.target.value } : x)))} /></Field>
            </div>
          ))}
          {call.others.length > 0 && <p className="text-xs text-ink-3">Also in the order, without prescription: {call.others.join(", ")}</p>}
        </fieldset>
        <Field label="Advice (optional)"><Textarea rows={3} maxLength={1000} value={f.advice} onChange={(e) => set({ advice: e.target.value })} /></Field>
        <label className="flex items-start gap-2 text-sm"><input required type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 size-4" /><span>I have spoken to the patient myself and prescribe these medicines.</span></label>
        <div className="flex flex-wrap gap-2"><Button loading={busy}>Issue prescription</Button><Button type="button" variant="ghost" onClick={() => setDeclining(!declining)}>Decline</Button></div>
      </form>
      {declining && (
        <form className="space-y-2 rounded-xl border border-danger/30 p-3" onSubmit={(e) => { e.preventDefault(); void act({ action: "decline", id: call.id, reason }, "Order cancelled"); }}>
          <Field label="Reason for the customer" hint="The whole order is cancelled. Money already paid goes to the refunds."><Input required minLength={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Please see a doctor in person for this" /></Field>
          <Button variant="danger" size="sm" loading={busy}>Decline and cancel the order</Button>
        </form>
      )}
    </Card>
  );
}
