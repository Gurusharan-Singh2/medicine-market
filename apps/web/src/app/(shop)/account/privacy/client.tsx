"use client";
import { api } from "@/components/client/fetcher";
import { Button } from "@/components/ui";
import { useState } from "react";

export function DeleteAccount() {
  const [step, setStep] = useState(0);
  if (step === 2) return <p className="font-semibold text-danger">Deletion requested. Our team will complete it and confirm by SMS.</p>;
  return step === 0 ? (
    <Button variant="outline" onClick={() => setStep(1)}>Request account deletion</Button>
  ) : (
    <div className="flex gap-2">
      <Button variant="danger" onClick={async () => { await api("/api/v1/account/delete", { method: "POST" }); setStep(2); }}>Yes, delete my account</Button>
      <Button variant="ghost" onClick={() => setStep(0)}>Cancel</Button>
    </div>
  );
}
