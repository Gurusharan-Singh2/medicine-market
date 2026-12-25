import { CategoryArt, CategoryTile } from "@/components/shop/category-tile";
import { categoryTree } from "@medical/core";
import Link from "next/link";

export const metadata = { title: "All categories", alternates: { canonical: "/categories" } };

export default async function Categories() {
  const { top, childrenOf } = await categoryTree();
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Shop by category</h1>
      <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-5 lg:grid-cols-7">
        {top.map((c) => (
          <CategoryTile key={c.id} category={c} />
        ))}
      </div>
      {top.filter((c) => childrenOf(c.id).length).map((c) => (
        <section key={c.id}>
          <h2 className="mb-2 font-bold">{c.name}</h2>
          <div className="flex flex-wrap gap-2">
            {childrenOf(c.id).map((s) => (
              <Link key={s.id} href={`/medicines/category/${s.slug}`} className="flex items-center gap-2 rounded-full border border-line bg-white py-1.5 pl-1.5 pr-3.5 text-sm">
                <CategoryArt category={s} className="size-8 rounded-full" /> {s.name}
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
