"use client";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

export function BackLink({ fallback }: { fallback: string }) {
  const router = useRouter();
  return (
    <button onClick={() => (history.length > 1 ? router.back() : router.push(fallback))} className="flex items-center gap-2 text-base font-semibold hover:underline">
      <ArrowLeft className="size-5" /> Back
    </button>
  );
}

export function OpenLocationLink({ children }: { children: React.ReactNode }) {
  return (
    <button onClick={() => window.dispatchEvent(new Event("open-location"))} className="font-semibold text-brand-600 underline">
      {children}
    </button>
  );
}
