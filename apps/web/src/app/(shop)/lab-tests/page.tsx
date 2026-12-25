import { InfiniteList } from "@/components/client/infinite-list";
import { EmptyState } from "@/components/ui";
import { listKey } from "@/lib/lists/key";
import { loadLabTests } from "@/lib/lists/shop";
import { FlaskConical, Home } from "lucide-react";
import Link from "next/link";

export const metadata = { title: "Book lab tests online", description: "Blood, urine, thyroid, diabetes, liver and kidney tests with home sample collection.", alternates: { canonical: "/lab-tests" } };

export default async function LabTests({ searchParams }: { searchParams: Promise<{ q?: string; category?: string }> }) {
  const sp = await searchParams;
  const filter = { packages: false, q: sp.q, category: sp.category };
  const first = await loadLabTests(filter, 0);
  const key = listKey(filter);
  const cats = ["Blood", "Urine", "Thyroid", "Diabetes", "Liver", "Kidney", "Heart", "Vitamins", "Infection", "Hormones"];
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-br from-teal-500 to-teal-600 p-5 text-white">
        <h1 className="text-xl font-extrabold">Lab tests & health checkups</h1>
        <p className="mt-1 flex items-center gap-1 text-sm opacity-90"><Home className="size-4" /> Home sample collection · compare labs near you</p>
        <form className="mt-3"><input name="q" defaultValue={sp.q} placeholder="Search tests e.g. thyroid, HbA1c" className="h-11 w-full rounded-xl px-3 text-sm text-ink" /></form>
      </div>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        <Link href="/health-packages" className="whitespace-nowrap rounded-full bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-600">Health packages</Link>
        {cats.map((c) => (
          <Link key={c} href={sp.category === c ? "/lab-tests" : `/lab-tests?category=${c}`} className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold ${sp.category === c ? "border-teal-500 bg-teal-50 text-teal-600" : "border-line bg-white"}`}>{c}</Link>
        ))}
      </div>
      {first.items.length ? <InfiniteList key={key} id={key} first={first} load={loadLabTests.bind(null, filter)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" /> : <EmptyState icon={<FlaskConical className="size-6" />} title="No tests found" body="Try another name or category." />}
    </div>
  );
}
