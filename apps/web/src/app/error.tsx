"use client";
import { LostPage, lostButton } from "@/components/shop/lost";

export default function Failed({ reset }: { error: Error; reset: () => void }) {
  return (
    <LostPage title="This page did not load" text="The problem is on our side. Your cart is safe. Please try again in a moment.">
      <button type="button" onClick={() => { reset(); location.reload(); }} className={`${lostButton} bg-brand-600 text-white`}>Try again</button>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load gets a broken page going again */}
      <a href="/" className={`${lostButton} bg-brand-50 text-brand-700`}>Home</a>
    </LostPage>
  );
}
