"use client";
import { cn } from "@/lib/utils";
import { Share2 } from "lucide-react";

export function ShareButton({ title, className }: { title: string; className?: string }) {
  return (
    <button
      type="button"
      className={cn("inline-flex items-center gap-1.5 font-semibold text-brand-600", className)}
      onClick={async () => {
        const url = location.href;
        if (navigator.share) await navigator.share({ title, url }).catch(() => {});
        else {
          await navigator.clipboard?.writeText(url);
          window.open(`https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`, "_blank", "noopener");
        }
      }}
    >
      <Share2 className="size-4" /> Share
    </button>
  );
}
