import { LostPage, lostButton } from "@/components/shop/lost";
import Link from "next/link";

export const metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <LostPage search title="We can't find this page" text="The link may be old, or the item is no longer sold. Search for it, or start again from the home page.">
      <Link href="/" className={`${lostButton} bg-brand-50 text-brand-700`}>Home</Link>
      <Link href="/help" className={`${lostButton} text-ink-2`}>Get help</Link>
    </LostPage>
  );
}
