import { memoize } from "./redis";
import { blogCategories, blogPosts, db } from "@medical/database";
import { and, desc, eq, lte, or, isNull, sql, ne } from "drizzle-orm";
import { audit, type Actor } from "./audit";
import { badRequest, forbidden, notFound } from "./errors";
import { can } from "./rbac";
import type { Role } from "@medical/database";

export function publishedWhere() {
  return and(eq(blogPosts.status, "published"), or(isNull(blogPosts.publishAt), lte(blogPosts.publishAt, new Date())));
}

async function listPostsUncached(opts: { category?: string; limit?: number; offset?: number; excludeId?: number } = {}) {
  return db
    .select({ id: blogPosts.id, slug: blogPosts.slug, title: blogPosts.title, excerpt: blogPosts.excerpt, imageUrl: blogPosts.imageUrl, category: blogCategories.name, categorySlug: blogCategories.slug, authorName: blogPosts.authorName, reviewerName: blogPosts.reviewerName, publishAt: blogPosts.publishAt, createdAt: blogPosts.createdAt, isDemo: blogPosts.isDemo })
    .from(blogPosts)
    .innerJoin(blogCategories, eq(blogCategories.id, blogPosts.categoryId))
    .where(and(publishedWhere(), opts.category ? eq(blogCategories.slug, opts.category) : undefined, opts.excludeId ? ne(blogPosts.id, opts.excludeId) : undefined))
    .orderBy(desc(sql`COALESCE(${blogPosts.publishAt}, ${blogPosts.createdAt})`), desc(blogPosts.id))
    .limit(opts.limit ?? 30)
    .offset(opts.offset ?? 0);
}

export async function getPost(slug: string) {
  const [r] = await db
    .select({ post: blogPosts, category: blogCategories.name, categorySlug: blogCategories.slug })
    .from(blogPosts)
    .innerJoin(blogCategories, eq(blogCategories.id, blogPosts.categoryId))
    .where(and(eq(blogPosts.slug, slug), publishedWhere()))
    .limit(1);
  return r ?? null;
}

/**
 * Editorial workflow: draft → in_review → approved (medical reviewer recorded) → published.
 * Publishing requires a named medical reviewer, so unreviewed (including AI-assisted) content can't go live.
 */
export async function transitionPost(actor: Actor & { role: Role }, postId: number, to: "in_review" | "approved" | "published" | "draft" | "archived", reviewer?: { name: string; credentials: string }) {
  const [p] = await db.select().from(blogPosts).where(eq(blogPosts.id, postId)).limit(1);
  if (!p) throw notFound();
  if (to === "approved" || to === "published" || to === "archived") if (!can(actor.role, "cms.publish")) throw forbidden();
  if (to === "in_review" && !can(actor.role, "cms.write")) throw forbidden();
  if (to === "approved") {
    if (!reviewer?.name || !reviewer.credentials) throw badRequest("Medical reviewer name and credentials are required");
    await db.update(blogPosts).set({ status: "approved", reviewerName: reviewer.name, reviewerCredentials: reviewer.credentials, medicallyReviewedAt: new Date(), nextReviewDate: sql`DATE_ADD(CURRENT_DATE, INTERVAL 365 DAY)` }).where(eq(blogPosts.id, postId));
  } else if (to === "published") {
    if (!p.reviewerName || !p.medicallyReviewedAt) throw badRequest("Article must be medically reviewed and approved before publishing");
    await db.update(blogPosts).set({ status: "published", publishAt: p.publishAt ?? new Date() }).where(eq(blogPosts.id, postId));
  } else await db.update(blogPosts).set({ status: to }).where(eq(blogPosts.id, postId));
  await audit(actor, `cms.${to}`, "blog_post", postId, reviewer);
}

/** Cached for 300s (memory + Redis). */
export const listPosts = memoize("posts", 300, listPostsUncached);
