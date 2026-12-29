import { ArticleCard, articleCover } from "@/components/shop/health-cards";
import { ShareButton } from "@/components/shop/share-button";
import { DemoNotice } from "@/components/ui";
import { articleBody } from "@/lib/article";
import { BRAND, fmtDate, SITE_URL } from "@/lib/utils";
import { getPost, listPosts } from "@medical/core";
import { ChevronRight, FlaskConical, ShieldCheck, Stethoscope } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const r = await getPost((await params).slug);
  if (!r) return {};
  return { title: r.post.seoTitle ?? r.post.title, description: r.post.seoDescription ?? r.post.excerpt, alternates: { canonical: `/wellness/${r.post.slug}` }, openGraph: { type: "article", title: r.post.title, description: r.post.excerpt } };
}

const NEXT_STEPS = [
  { href: "/doctors", icon: Stethoscope, title: "Find a doctor", text: "Book a clinic visit near you", tone: "bg-info-bg text-info" },
  { href: "/lab-tests", icon: FlaskConical, title: "Book a lab test", text: "Sample collected at home", tone: "bg-teal-50 text-teal-600" },
];

export default async function Article({ params }: { params: Promise<{ slug: string }> }) {
  const r = await getPost((await params).slug);
  if (!r) notFound();
  const p = r.post;
  const [cover, same, latest] = await Promise.all([
    articleCover({ imageUrl: p.imageUrl, categorySlug: r.categorySlug }),
    listPosts({ category: r.categorySlug, limit: 3, excludeId: p.id }),
    listPosts({ limit: 6, excludeId: p.id }),
  ]);
  // The same category first, filled up with the newest.
  const more = [...same, ...latest.filter((x) => !same.some((y) => y.id === x.id))].slice(0, 3);
  const { html, headings, minutes } = articleBody(p.body, p);
  const published = p.publishAt ?? p.createdAt;
  // The reviewer of a demo article is made up: do not call it reviewed.
  const reviewer = p.isDemo ? null : p.reviewerName;
  const ld = { "@context": "https://schema.org", "@type": "Article", headline: p.title, description: p.excerpt, image: new URL(cover, SITE_URL).href, datePublished: published.toISOString(), dateModified: p.updatedAt.toISOString(), author: { "@type": "Person", name: p.authorName }, reviewedBy: reviewer ? { "@type": "Person", name: reviewer } : undefined, publisher: { "@type": "Organization", name: BRAND }, mainEntityOfPage: `${SITE_URL}/wellness/${p.slug}` };
  return (
    <article className="mx-auto max-w-[1080px] space-y-5 md:space-y-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />

      <header className="overflow-hidden rounded-[22px] border border-line bg-white md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={cover} alt="" width={640} height={360} fetchPriority="high" className="aspect-video w-full object-cover md:order-2 md:aspect-auto md:h-full md:min-h-[320px]" />
        <div className="flex flex-col p-4 pt-5 md:justify-center md:p-9">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[13px] font-medium text-ink-3">
            <Link href="/wellness" className="hover:text-brand-700">Wellness</Link>
            <ChevronRight className="size-3.5" aria-hidden />
            <Link href={`/wellness?category=${r.categorySlug}`} className="font-semibold text-brand-700 hover:underline">{r.category}</Link>
          </nav>
          <h1 className="mt-3 text-balance text-[26px] font-extrabold leading-[1.15] tracking-tight md:text-[38px]">{p.title}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-2 md:text-[17px]">{p.excerpt}</p>
          <div className="mt-5 flex items-center justify-between gap-4 md:mt-7">
            <div className="min-w-0 text-[13px] leading-snug text-ink-3">
              <p className="truncate text-sm font-semibold text-ink">{p.authorName}</p>
              <p><time dateTime={published.toISOString()}>{fmtDate(published, false)}</time>, {minutes} min read</p>
            </div>
            <ShareButton title={p.title} className="h-11 shrink-0 rounded-full border border-line px-5 text-sm transition hover:border-brand-500 hover:bg-brand-50" />
          </div>
        </div>
      </header>

      {p.isDemo && <DemoNotice>Demo article for layout testing. It is not medical advice, and must be replaced with professionally written, medically reviewed content before launch.</DemoNotice>}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-6">
        <div className="rounded-[22px] border border-line bg-white p-4 py-5 md:p-9">
          <div className="prose-article max-w-[68ch]" dangerouslySetInnerHTML={{ __html: html }} />
          {reviewer && (
            <div className="mt-8 flex gap-3 rounded-2xl bg-info-bg p-4 text-sm text-ink-2">
              <ShieldCheck className="size-6 shrink-0 text-info" aria-hidden />
              <div>
                <p className="font-bold text-ink">Medically reviewed by {reviewer}{p.reviewerCredentials ? `, ${p.reviewerCredentials}` : ""}</p>
                {p.medicallyReviewedAt && <p>Reviewed on {fmtDate(p.medicallyReviewedAt, false)}{p.nextReviewDate ? `. Next review by ${fmtDate(`${p.nextReviewDate}T12:00:00+05:30`, false)}` : ""}</p>}
              </div>
            </div>
          )}
        </div>

        <aside className="space-y-5 lg:sticky lg:top-32 lg:self-start">
          {headings.length > 1 && (
            <nav aria-labelledby="on-this-page" className="rounded-[22px] border border-line bg-white p-5 max-lg:hidden">
              <h2 id="on-this-page" className="text-[15px] font-bold">On this page</h2>
              <ul className="mt-2 space-y-0.5 text-sm">{headings.map((h) => <li key={h.id}><a href={`#${h.id}`} className="block py-1.5 leading-snug text-ink-2 hover:text-brand-700">{h.text}</a></li>)}</ul>
            </nav>
          )}
          <section aria-labelledby="next-steps" className="rounded-[22px] border border-line bg-white p-4 md:p-5">
            <h2 id="next-steps" className="text-[15px] font-bold">Have a health question?</h2>
            <div className="mt-3 grid gap-2.5 sm:max-lg:grid-cols-2">
              {NEXT_STEPS.map(({ href, icon: Icon, title, text, tone }) => (
                <Link key={href} href={href} className="group flex items-center gap-3 rounded-2xl border border-line p-3 transition hover:border-brand-500">
                  <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${tone}`}><Icon className="size-[22px]" aria-hidden /></span>
                  <span className="min-w-0 flex-1 leading-snug"><b className="block text-sm">{title}</b><span className="text-[13px] text-ink-3">{text}</span></span>
                  <ChevronRight className="size-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              ))}
            </div>
          </section>
        </aside>
      </div>

      {more.length > 0 && (
        <section aria-labelledby="read-next" className="pt-2">
          <div className="mb-3 flex items-end justify-between gap-3">
            <h2 id="read-next" className="text-xl font-bold tracking-tight">Read next</h2>
            <Link href="/wellness" className="text-sm font-semibold text-brand-700 hover:underline">All articles</Link>
          </div>
          <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-3 md:px-0">
            {more.map((x) => <div key={x.id} className="flex w-[270px] shrink-0 snap-center md:w-auto [&>a]:w-full"><ArticleCard post={x} /></div>)}
          </div>
        </section>
      )}
    </article>
  );
}
