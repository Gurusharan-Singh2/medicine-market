import { ShareButton } from "@/components/shop/share-button";
import { Badge, Card, DemoNotice } from "@/components/ui";
import { cleanHtml } from "@/lib/sanitize";
import { BRAND, fmtDate, SITE_URL } from "@/lib/utils";
import { getPost, listPosts } from "@medical/core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const r = await getPost((await params).slug);
  if (!r) return {};
  return { title: r.post.seoTitle ?? r.post.title, description: r.post.seoDescription ?? r.post.excerpt, alternates: { canonical: `/wellness/${r.post.slug}` }, openGraph: { type: "article", title: r.post.title, description: r.post.excerpt } };
}

export default async function Article({ params }: { params: Promise<{ slug: string }> }) {
  const r = await getPost((await params).slug);
  if (!r) notFound();
  const p = r.post;
  const related = await listPosts({ category: r.categorySlug, limit: 3, excludeId: p.id });
  const ld = { "@context": "https://schema.org", "@type": "Article", headline: p.title, description: p.excerpt, datePublished: (p.publishAt ?? p.createdAt).toISOString(), dateModified: p.updatedAt.toISOString(), author: { "@type": "Person", name: p.authorName }, reviewedBy: p.reviewerName ? { "@type": "Person", name: p.reviewerName } : undefined, publisher: { "@type": "Organization", name: BRAND }, mainEntityOfPage: `${SITE_URL}/wellness/${p.slug}` };
  return (
    <article className="mx-auto max-w-2xl space-y-4">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <nav className="text-xs text-ink-3"><Link href="/wellness">Wellness</Link> / <Link href={`/wellness?category=${r.categorySlug}`}>{r.category}</Link></nav>
      <h1 className="text-2xl font-extrabold leading-tight">{p.title}</h1>
      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
        <span>By {p.authorName}</span>·<span>{fmtDate(p.publishAt ?? p.createdAt, false)}</span>
        {p.reviewerName && <Badge tone="blue">Medically reviewed by {p.reviewerName}{p.reviewerCredentials ? `, ${p.reviewerCredentials}` : ""}</Badge>}
        <ShareButton title={p.title} />
      </div>
      {p.isDemo && <DemoNotice>Demo article for layout testing — not medical advice, and must be replaced with professionally written, medically reviewed content before launch.</DemoNotice>}
      <div className="prose-article" dangerouslySetInnerHTML={{ __html: cleanHtml(p.body) }} />
      {p.nextReviewDate && <p className="text-xs text-ink-3">Next scheduled review: {p.nextReviewDate}</p>}
      {related.length > 0 && (
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-bold">Related articles</h2>
          <ul className="space-y-1 text-sm">{related.map((x) => <li key={x.id}><Link className="text-brand-600 hover:underline" href={`/wellness/${x.slug}`}>{x.title}</Link></li>)}</ul>
        </Card>
      )}
    </article>
  );
}
