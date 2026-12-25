"use client";
import { Heart } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError } from "@/components/client/fetcher";
import { cn } from "@/lib/utils";

export function WishlistButton({ productId }: { productId: number }) {
  const [on, setOn] = useState(false);
  const router = useRouter();
  useEffect(() => {
    api<{ items: { productId: number }[] }>("/api/v1/wishlist")
      .then((r) => setOn(r.items.some((i) => i.productId === productId)))
      .catch(() => {});
  }, [productId]);
  return (
    <button
      onClick={async () => {
        try {
          await api("/api/v1/wishlist", { body: { productId, on: !on } });
          setOn(!on);
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) router.push(`/login?next=${encodeURIComponent(location.pathname)}`);
        }
      }}
      className="grid size-10 place-items-center rounded-full border border-line bg-white"
      aria-pressed={on}
      aria-label={on ? "Remove from wishlist" : "Add to wishlist"}
    >
      <Heart className={cn("size-5", on ? "fill-danger text-danger" : "text-ink-3")} />
    </button>
  );
}
