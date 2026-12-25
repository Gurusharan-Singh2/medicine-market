import { ArticleCard } from "@/components/shop/health-cards";
import { fmtDate } from "@/lib/utils";
import { listPosts } from "@medical/core";
import { blogCategories, db } from "@medical/database";
import Link from "next/link";

export const metadata = { title: "Health & wellness articles", description: "Medically reviewed health and wellness reading.", alternates: { canonical: "/wellness" } };

export default async function Wellness({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category } = await searchParams;
  const [posts, cats] = await Promise.all([listPosts({ category }), db.select().from(blogCategories)]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Wellness</h1>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        <Link href="/wellness" className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold ${!category ? "border-brand-500 bg-brand-50" : "border-line bg-white"}`}>All</Link>
        {cats.map((c) => <Link key={c.id} href={`/wellness?category=${c.slug}`} className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold ${category === c.slug ? "border-brand-500 bg-brand-50" : "border-line bg-white"}`}>{c.name}</Link>)}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {posts.map((p) => <ArticleCard key={p.id} post={p} meta={`${fmtDate(p.publishAt ?? p.createdAt, false)} · Reviewed by ${p.reviewerName}`} />)}
      </div>
    </div>
  );
}
