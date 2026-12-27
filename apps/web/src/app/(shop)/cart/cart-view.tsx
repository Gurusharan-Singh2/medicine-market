"use client";
import { useCart } from "@/components/client/cart-context";
import { CartPanel } from "@/components/client/cart-panel";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

/** /cart page: the same panel as the mini cart. `?add=12:1,34:2` (shared cart links) adds those items first. */
export function CartView() {
  const { ready, setQty } = useCart();
  const router = useRouter();
  const params = useSearchParams();
  const add = params.get("add");
  useEffect(() => {
    if (!ready || !add) return;
    const pairs = add.split(",").slice(0, 20).map((x) => x.split(":").map(Number)).filter(([id, qty]) => Number.isInteger(id) && id! > 0 && Number.isInteger(qty) && qty! >= 1);
    void Promise.all(pairs.map(([id, qty]) => setQty(id!, Math.min(10, qty!)))).finally(() => router.replace("/cart"));
  }, [ready, add]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div data-cart-page className="-mx-4 -mt-4 bg-[#f4f6fb] md:mx-auto md:mt-0 md:max-w-xl md:rounded-2xl">
      <CartPanel page />
    </div>
  );
}
