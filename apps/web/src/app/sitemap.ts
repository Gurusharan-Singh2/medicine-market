export const dynamic = "force-dynamic";
import { SITE_URL } from "@/lib/utils";
import { listPosts } from "@medical/core";
import { cities, categories, db, doctors, labTests, products, specializations } from "@medical/database";
import { and, eq } from "drizzle-orm";
import type { MetadataRoute } from "next";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [p, c, t, d, posts, sp, ct] = await Promise.all([
    db.select({ slug: products.slug }).from(products).where(and(eq(products.active, true), eq(products.restricted, false))),
    db.select({ slug: categories.slug }).from(categories),
    db.select({ slug: labTests.slug }).from(labTests),
    db.select({ slug: doctors.slug }).from(doctors).where(eq(doctors.published, true)),
    listPosts({ limit: 1000 }),
    db.select({ slug: specializations.slug }).from(specializations),
    db.select({ slug: cities.slug }).from(cities),
  ]);
  const u = (path: string, priority = 0.6) => ({ url: `${SITE_URL}${path}`, priority, changeFrequency: "daily" as const });
  return [
    u("/", 1), u("/medicines", 0.9), u("/lab-tests", 0.9), u("/health-packages", 0.8), u("/doctors", 0.8), u("/wellness", 0.7), u("/categories", 0.7),
    ...c.map((x) => u(`/medicines/category/${x.slug}`, 0.8)),
    ...p.map((x) => u(`/medicine/${x.slug}`)),
    ...t.map((x) => u(`/lab-tests/${x.slug}`)),
    ...d.map((x) => u(`/doctor/${x.slug}`, 0.5)),
    ...ct.flatMap((city) => sp.map((s) => u(`/doctors/${city.slug}/${s.slug}`, 0.5))),
    ...posts.map((x) => u(`/wellness/${x.slug}`, 0.5)),
  ];
}
