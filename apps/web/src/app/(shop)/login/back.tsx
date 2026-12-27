"use client";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

/** Phones have no header on this page, so this is the way out. */
export function LoginBack() {
  const router = useRouter();
  return (
    <button type="button" aria-label="Back" onClick={() => (history.length > 1 ? router.back() : router.push("/"))} className="absolute left-3.5 top-[calc(var(--safe-top)+0.875rem)] z-10 grid size-11 place-items-center rounded-full bg-white shadow-card md:hidden">
      <ArrowLeft className="size-5" aria-hidden />
    </button>
  );
}
