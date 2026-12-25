import { CategoryIcon } from "@/components/shop/icons";
import { categoryTree } from "@medical/core";
import Link from "next/link";

export const metadata = { title: "All categories", alternates: { canonical: "/categories" } };

export default async function Categories() {
  const { top, childrenOf } = await categoryTree();
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Shop by category</h1>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {top.map((c) => (
          <Link key={c.id} href={`/medicines/category/${c.slug}`} className="flex flex-col items-center gap-2 rounded-card border border-line bg-white p-3 text-center shadow-card">
            <span className="grid size-14 place-items-center rounded-2xl" style={{ background: c.color }}>
              <CategoryIcon name={c.icon} className="size-7 text-ink-2" />
            </span>
            <span className="text-xs font-semibold leading-tight">{c.name}</span>
          </Link>
        ))}
      </div>
      {top.filter((c) => childrenOf(c.id).length).map((c) => (
        <section key={c.id}>
          <h2 className="mb-2 font-bold">{c.name}</h2>
          <div className="flex flex-wrap gap-2">
            {childrenOf(c.id).map((s) => (
              <Link key={s.id} href={`/medicines/category/${s.slug}`} className="flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-sm">
                <CategoryIcon name={s.icon} className="size-4 text-ink-2" /> {s.name}
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
