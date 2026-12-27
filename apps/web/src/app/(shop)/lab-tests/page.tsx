import { InfiniteList } from "@/components/client/infinite-list";
import { EmptyState } from "@/components/ui";
import { listKey } from "@/lib/lists/key";
import { loadLabTests } from "@/lib/lists/shop";
import { CARD_GRID } from "@/components/shop/doctor-list";
import { RoundLink } from "@/components/shop/round-link";
import { getImages } from "@/lib/storefront";
import { imageFor } from "@medical/core";
import { FlaskConical, Search } from "lucide-react";

export const metadata = { title: "Book lab tests online", description: "Blood, urine, thyroid, diabetes, liver and kidney tests with home sample collection.", alternates: { canonical: "/lab-tests" } };

export default async function LabTests({ searchParams }: { searchParams: Promise<{ q?: string; category?: string }> }) {
  const sp = await searchParams;
  const filter = { packages: false, q: sp.q, category: sp.category };
  const first = await loadLabTests(filter, 0);
  const key = listKey(filter);
  const images = await getImages();
  const cats = ["Blood", "Urine", "Thyroid", "Diabetes", "Liver", "Kidney", "Heart", "Vitamins", "Infection", "Hormones"];
  return (
    <div className="space-y-4">
      <div className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-teal-500 to-teal-600 p-5 text-white md:p-8">
        {/* eslint-disable-next-line @next/next/no-img-element -- static SVG */}
        <img src="/health/labs/blood.svg" alt="" className="absolute right-0 top-1 -z-10 w-28 md:-bottom-3 md:top-auto md:right-10 md:w-56" />
        <h1 className="max-w-[62%] text-2xl font-extrabold leading-tight tracking-tight md:text-4xl">Lab tests at home</h1>
        <p className="mt-1.5 max-w-[60%] text-sm text-white/90 md:text-base">A trained person collects the sample. You compare labs near you.</p>
        <form className="mt-4 flex h-12 max-w-xl items-center gap-2.5 rounded-2xl bg-white pl-4 pr-1 text-ink focus-within:ring-4 focus-within:ring-white/40 md:h-14">
          <Search className="size-5 shrink-0 text-teal-600" aria-hidden />
          <input name="q" defaultValue={sp.q} aria-label="Search lab tests" placeholder="Thyroid, HbA1c…" className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink-3" />
          <button className="h-10 rounded-xl bg-teal-600 px-4 text-sm font-semibold text-white md:h-12">Search</button>
        </form>
      </div>
      <nav aria-label="Kinds of tests" className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4">
        {[{ href: "/health-packages", name: "Packages", art: "/health/packages/essential.svg", on: false }, ...cats.map((c) => ({ href: sp.category === c ? "/lab-tests" : `/lab-tests?category=${c}`, name: c, art: imageFor(images, `lab:${c.toLowerCase()}`) ?? "/health/labs/blood.svg", on: sp.category === c }))].map((c) => <RoundLink key={c.name} {...c} tone="teal" />)}
      </nav>
      {first.items.length ? <InfiniteList key={key} id={key} first={first} load={loadLabTests.bind(null, filter)} className={CARD_GRID} /> : <EmptyState icon={<FlaskConical className="size-6" />} title="No tests found" body="Try another name or category." />}
    </div>
  );
}
