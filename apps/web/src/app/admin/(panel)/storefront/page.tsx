import { Card } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { bannerImage, getSetting, homeSections, imageFor, listCategories, listLabTests, listSpecializations, pickTheme, themeLook } from "@medical/core";
import { banners, blogCategories, db } from "@medical/database";
import { asc } from "drizzle-orm";
import { BannerManager } from "./banners";
import { HomeEditor } from "./home-editor";
import { PictureManager, type PictureRow } from "./pictures";
import { ThemeManager } from "./themes";

const dedupe = (rows: PictureRow[]) => [...new Map(rows.map((r) => [r.key, r])).values()];

export default async function Storefront() {
  await requireUser({ roles: ["admin"], permission: "coupons.manage" });
  const [storefront, home, images, service, cats, bannerRows, tests, packs, specs, blogCats] = await Promise.all([
    getSetting("storefront"), getSetting("home"), getSetting("images"), getSetting("service"), listCategories(), db.select().from(banners).orderBy(asc(banners.sortOrder)),
    listLabTests({ packages: false }), listLabTests({ packages: true }), listSpecializations(), db.select().from(blogCategories).orderBy(asc(blogCategories.name)),
  ]);
  const live = pickTheme(storefront, new Date(), service.timeZone);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: service.timeZone }).format(new Date());
  const row = (group: string, key: string, label: string): PictureRow => ({ group, key, label, own: images[key] ?? "", fallback: imageFor({}, key) });
  const pictures = dedupe([
    ...tests.map((t) => row("Lab test groups", `lab:${t.category.toLowerCase()}`, t.category)),
    ...packs.map((t) => ({ ...row("Health packages", `package:${t.slug}`, t.name) })),
    ...specs.map((s) => row("Doctor specialties", `specialty:${s.slug}`, s.name)),
    ...blogCats.map((c) => row("Article topics", `article:${c.slug}`, c.name)),
    row("Coupons", "offer:percent", "Percent discount"),
    row("Coupons", "offer:flat", "Flat ₹ discount"),
  ]);
  const categoryOptions = cats.map((c) => ({ slug: c.slug, name: c.parentId ? `— ${c.name}` : c.name, image: imageFor(images, `category:${c.slug}`) }));
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Home page & themes</h1>
        <p className="mt-1 text-sm text-ink-3">Changes show on the site within about 15 seconds. Category names, colours and pictures are in Catalogue; articles are in Wellness CMS; coupons are in Coupons.</p>
      </div>
      <Card className="p-4"><ThemeManager initial={{ ...storefront, themes: storefront.themes.map((t) => ({ ...t, ...themeLook(t) })) }} liveId={live?.id ?? null} today={today} categories={categoryOptions} /></Card>
      <Card className="p-4"><BannerManager rows={bannerRows.map((b) => ({ id: b.id, title: b.title, subtitle: b.subtitle ?? "", cta: b.cta ?? "", href: b.href, tone: b.tone, sortOrder: b.sortOrder, active: b.active, image: images[`banner:${b.id}`] ?? "", fallback: bannerImage({}, b) }))} /></Card>
      <Card className="p-4"><HomeEditor initial={{ ...home, sections: homeSections(home) }} categories={categoryOptions} /></Card>
      <Card className="p-4"><PictureManager rows={pictures} /></Card>
    </div>
  );
}
