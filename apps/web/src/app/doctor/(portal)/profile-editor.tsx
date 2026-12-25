"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Button, Card, Field, Input, Textarea } from "@/components/ui";
import { useState } from "react";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function ProfileEditor(p: { fee: number; languages: string; about: string; clinicPhone: string; schedule: Record<string, string[]> }) {
  const toast = useToast();
  const [fee, setFee] = useState(String(p.fee));
  const [languages, setLanguages] = useState(p.languages);
  const [about, setAbout] = useState(p.about);
  const [phone, setPhone] = useState(p.clinicPhone);
  const [sched, setSched] = useState<Record<string, string>>(Object.fromEntries(DAYS.map((_, i) => [String(i), (p.schedule[String(i)] ?? []).join(", ")])));
  return (
    <Card className="space-y-3 p-4">
      <h2 className="font-bold">Practice details & weekly slots</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Consultation fee (₹)"><Input value={fee} onChange={(e) => setFee(e.target.value)} inputMode="decimal" /></Field>
        <Field label="Languages"><Input value={languages} onChange={(e) => setLanguages(e.target.value)} /></Field>
        <Field label="Clinic phone"><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
      </div>
      <Field label="About"><Textarea value={about} onChange={(e) => setAbout(e.target.value)} /></Field>
      <div className="grid gap-2 sm:grid-cols-2">
        {DAYS.map((d, i) => <Field key={d} label={`${d} slots (HH:MM, comma separated)`}><Input value={sched[String(i)]} onChange={(e) => setSched({ ...sched, [String(i)]: e.target.value })} /></Field>)}
      </div>
      <Button onClick={async () => {
        const schedule = Object.fromEntries(Object.entries(sched).map(([k, v]) => [k, v.split(",").map((s) => s.trim()).filter(Boolean)]));
        try { await api("/api/v1/doctor/profile", { method: "PUT", body: { fee: Number(fee), languages, about, clinicPhone: phone || undefined, schedule } }); toast("Profile saved"); } catch (e) { toast((e as Error).message, "err"); }
      }}>Save</Button>
    </Card>
  );
}
