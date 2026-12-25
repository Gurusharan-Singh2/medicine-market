import { Badge, Card } from "@/components/ui";
import { inr } from "@/lib/utils";
import { listLabTests } from "@medical/core";
import { Home } from "lucide-react";
import Link from "next/link";

export const metadata = { title: "Book lab tests online", description: "Blood, urine, thyroid, diabetes, liver and kidney tests with home sample collection.", alternates: { canonical: "/lab-tests" } };

export default async function LabTests({ searchParams }: { searchParams: Promise<{ q?: string; category?: string }> }) {
  const sp = await searchParams;
  const tests = await listLabTests({ packages: false, q: sp.q, category: sp.category });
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
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tests.map((t) => (
          <Link key={t.id} href={`/lab-tests/${t.slug}`}>
            <Card className="h-full p-4 hover:border-teal-500">
              <div className="flex items-start justify-between gap-2"><h2 className="font-semibold">{t.name}</h2>{t.popular && <Badge tone="teal">Popular</Badge>}</div>
              <p className="mt-1 text-xs text-ink-3">{t.parameters} parameter{t.parameters > 1 ? "s" : ""} · {t.sampleType} · Report in {t.reportHours}h</p>
              {t.preparation && <p className="mt-1 text-xs text-warn">{t.preparation}</p>}
              <div className="mt-2 text-sm"><b>{t.minPrice ? `From ${inr(t.minPrice)}` : inr(t.mrp)}</b> {t.minPrice && <span className="text-xs text-ink-3 line-through">{inr(t.mrp)}</span>}</div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
