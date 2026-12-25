"use client";
import { Share2 } from "lucide-react";

export function ShareButton({ title }: { title: string }) {
  return (
    <button
      className="inline-flex items-center gap-1 font-semibold text-brand-600"
      onClick={async () => {
        const url = location.href;
        if (navigator.share) await navigator.share({ title, url }).catch(() => {});
        else {
          await navigator.clipboard?.writeText(url);
          window.open(`https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`, "_blank", "noopener");
        }
      }}
    >
      <Share2 className="size-3.5" /> Share
    </button>
  );
}
