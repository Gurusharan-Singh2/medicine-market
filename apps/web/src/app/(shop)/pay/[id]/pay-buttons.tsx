"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Button } from "@/components/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function PayButtons({ providerOrderId, back }: { providerOrderId: string; back: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const go = async (outcome: "success" | "failure") => {
    setBusy(outcome);
    try {
      await api("/api/v1/payments/mock/complete", { body: { providerOrderId, outcome } });
      toast(outcome === "success" ? "Payment successful" : "Payment failed", outcome === "success" ? "ok" : "err");
      router.push(back);
    } catch (e) {
      toast((e as Error).message, "err");
      setBusy(null);
    }
  };
  return (
    <div className="mt-4 grid gap-2">
      <Button size="lg" onClick={() => go("success")} loading={busy === "success"}>Simulate successful payment</Button>
      <Button size="lg" variant="outline" onClick={() => go("failure")} loading={busy === "failure"}>Simulate failed payment</Button>
    </div>
  );
}
