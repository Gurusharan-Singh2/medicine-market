"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Button, Textarea } from "@/components/ui";
import { cn } from "@/lib/utils";
import { useState } from "react";

const TOPICS = [["order", "Order"], ["payment", "Payment or refund"], ["prescription", "Prescription"], ["lab", "Lab test"], ["doctor", "Doctor visit"], ["account", "My account"], ["other", "Something else"]] as const;

export function HelpForm() {
  const toast = useToast();
  const [topic, setTopic] = useState<(typeof TOPICS)[number]>(TOPICS[0]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  if (sent) return <p role="status" className="mt-2 rounded-xl bg-brand-50 px-4 py-3 font-semibold text-brand-700">We have your message and will contact you.</p>;
  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await api("/api/v1/support", { body: { category: topic[0], subject: topic[1], message } });
          setSent(true);
        } catch (x) {
          toast((x as Error).message, "err");
          setBusy(false);
        }
      }}
    >
      <div className="flex flex-wrap gap-2">
        {TOPICS.map((t) => <button key={t[0]} type="button" aria-pressed={topic === t} onClick={() => setTopic(t)} className={cn("min-h-10 rounded-full border px-4 text-sm font-medium", topic === t ? "border-brand-600 bg-brand-50 text-brand-700" : "border-line bg-white")}>{t[1]}</button>)}
      </div>
      <Textarea aria-label="Your message" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="What happened?" maxLength={2000} required minLength={5} className="rounded-xl text-base md:text-sm" />
      <Button size="lg" loading={busy} disabled={message.trim().length < 5}>Send message</Button>
    </form>
  );
}
