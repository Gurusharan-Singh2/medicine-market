import { InfiniteList } from "@/components/client/infinite-list";
import { listKey } from "@/lib/lists/key";
import { loadPosts } from "@/lib/lists/shop";
import { blogCategories, db } from "@medical/database";
import Link from "next/link";

export const metadata = { title: "Health & wellness articles", description: "Medically reviewed health and wellness reading.", alternates: { canonical: "/wellness" } };

export default async function Wellness({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category } = await searchParams;
  const [first, cats] = await Promise.all([loadPosts(category, 0), db.select().from(blogCategories)]);
  const key = listKey(category);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Wellness</h1>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        <Link href="/wellness" className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold ${!category ? "border-brand-500 bg-brand-50" : "border-line bg-white"}`}>All</Link>
        {cats.map((c) => <Link key={c.id} href={`/wellness?category=${c.slug}`} className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold ${category === c.slug ? "border-brand-500 bg-brand-50" : "border-line bg-white"}`}>{c.name}</Link>)}
      </div>
      <InfiniteList key={key} id={key} first={first} load={loadPosts.bind(null, category)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" />
    </div>
  );
}
