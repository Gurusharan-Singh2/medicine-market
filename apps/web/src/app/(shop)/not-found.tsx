import { EmptyState } from "@/components/ui";
import { SearchX } from "lucide-react";
import Link from "next/link";

/** Inside the shop, for example a medicine that is no longer sold: header and search stay. */
export default function NotFound() {
  return (
    <EmptyState
      icon={<SearchX className="size-6" />}
      title="We can't find this page"
      body="The item may no longer be sold. Search for it above, or look through the categories."
      action={<div className="flex gap-3"><Link href="/categories" className="flex h-11 items-center rounded-xl bg-brand-600 px-5 font-semibold text-white">All categories</Link><Link href="/" className="flex h-11 items-center rounded-xl bg-brand-50 px-5 font-semibold text-brand-700">Home</Link></div>}
    />
  );
}
