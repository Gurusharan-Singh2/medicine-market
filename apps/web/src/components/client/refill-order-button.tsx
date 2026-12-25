"use client";
import { useCart } from "@/components/client/cart-context";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Button } from "@/components/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** One tap: the usual quantity goes in the cart, and the cart opens. */
export function RefillOrderButton({ productIds, label = "Order again", size = "sm", variant = "primary" }: { productIds: number[]; label?: string; size?: "sm" | "md"; variant?: "primary" | "outline" }) {
  const router = useRouter();
  const toast = useToast();
  const { refresh } = useCart();
  const [busy, setBusy] = useState(false);
  return (
    <Button size={size} variant={variant} loading={busy} onClick={async () => {
      setBusy(true);
      try {
        const r = await api<{ added: number; skipped: number }>("/api/v1/refills/cart", { body: { productIds } });
        await refresh();
        if (!r.added) toast("Not available near you right now", "err");
        else { toast(r.skipped ? `Added to cart · ${r.skipped} not available` : "Added to cart"); router.push("/cart"); }
      } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
    }}>
      {label}
    </Button>
  );
}
