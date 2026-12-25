"use client";
import { useCart } from "@/components/client/cart-context";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Button } from "@/components/ui";
import { RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function ReorderButton({ code, label = "Reorder", variant = "outline" }: { code: string; label?: string; variant?: "outline" | "primary" }) {
  const router = useRouter();
  const toast = useToast();
  const { refresh } = useCart();
  const [busy, setBusy] = useState(false);
  return (
    <Button size="sm" variant={variant} loading={busy} onClick={async () => {
      setBusy(true);
      try {
        const r = await api<{ added: number; skipped: number }>(`/api/v1/orders/${code}/reorder`, { method: "POST" });
        await refresh();
        if (!r.added) toast("These items aren't available near you right now", "err");
        else { toast(`${r.added} item${r.added > 1 ? "s" : ""} added to cart${r.skipped ? ` · ${r.skipped} unavailable` : ""}`); router.push("/cart"); }
      } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
    }}>
      <RotateCcw className="size-4" /> {label}
    </Button>
  );
}
