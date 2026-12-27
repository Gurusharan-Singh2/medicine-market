import { route } from "@/lib/api";
import { getActiveTheme, getImages } from "@/lib/storefront";
import { bannerImage, cached, currentOperations, getSetting, imageFor, listPosts, shopCategories } from "@medical/core";
import { banners, db } from "@medical/database";
import { eq } from "drizzle-orm";

/** Everything needed to draw the home page (for the mobile apps): surge and order stop, active theme, sections, services, banners, categories and articles. */
export const GET = route({ cacheControl: "public, s-maxage=60, stale-while-revalidate=300" }, async () => {
  const [{ theme }, home, images, bannerRows, categories, articles] = await Promise.all([
    getActiveTheme(),
    getSetting("home"),
    getImages(),
    cached("banners:active", 120, () => db.select().from(banners).where(eq(banners.active, true)).orderBy(banners.sortOrder)),
    shopCategories(),
    listPosts({ limit: 8 }),
  ]);
  return {
    ...(await currentOperations()),
    theme,
    sections: home.sections.filter((s) => s.enabled),
    services: home.services.filter((s) => s.enabled),
    banners: bannerRows.map((b) => ({ id: b.id, title: b.title, subtitle: b.subtitle, cta: b.cta, href: b.href, tone: b.tone, image: bannerImage(images, b) })),
    categories: categories.map((c) => ({ ...c, image: imageFor(images, `category:${c.slug}`) })),
    articles: articles.map((p) => ({ ...p, imageUrl: p.imageUrl ?? imageFor(images, `article:${p.categorySlug}`) })),
  };
});
