import { AddToCart } from "@/components/client/add-to-cart";
import { BackLink, OpenLocationLink } from "@/components/pdp/back";
import { BuyBox } from "@/components/pdp/buy-box";
import { Carousel } from "@/components/pdp/carousel";
import { ReadMore } from "@/components/pdp/read-more";
import { Gallery, type Slide } from "@/components/pdp/gallery";
import { PlusCard, PriceTag } from "@/components/pdp/plus-card";
import { EtaChip, ProductThumb } from "@/components/shop/product-card";
import { TrackRecentlyViewed } from "@/components/shop/recently-viewed";
import { Badge, DemoNotice } from "@/components/ui";
import { deliveryEta, getLocation, servingVendorIds } from "@/lib/location";
import { BRAND, fmtDate, inr, SITE_URL } from "@/lib/utils";
import { availability, boughtLabel, crossSell, doctorCallsOpen, getProductBySlug, nearestBatchInfo, recentPurchaseCounts, sameComposition } from "@medical/core";
import { BadgeCheck, FileText, FlaskConical, PackageCheck, ShieldAlert, ShieldCheck, Thermometer } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await getProductBySlug((await params).slug);
  if (!p) return {};
  const title = `${p.product.name} — ${p.product.packSize}`;
  return { title, description: `${p.product.name} (${p.composition ?? p.product.form}). Check price and availability near you on ${BRAND}.`, alternates: { canonical: `/medicine/${p.product.slug}` }, openGraph: { title, type: "website" } };
}

/** Price per unit from the pack size, e.g. "Strip of 15 tablets" → "₹2.00/tablet". */
function unitPrice(packSize: string, price: number): string | null {
  const m = packSize.match(/(\d+(?:\.\d+)?)\s*(tablets?|capsules?|ml|g|gm|sachets?|strips?|wipes|pcs|pieces|condoms|strips)?/i);
  if (!m) return null;
  const n = Number(m[1]);
  if (!n || n === 1) return null;
  const unit = (m[2] ?? "pc").toLowerCase().replace(/s$/, "").replace("piece", "pc").replace("condom", "pc").replace("wipe", "pc");
  return `${inr((price / n).toFixed(2))}/${unit}`;
}

function InfoTile({ icon, title, lines, small }: { icon: React.ReactNode; title: string; lines: string[]; small?: boolean }) {
  return (
    <div className={`grid w-full place-items-center rounded-2xl bg-bg-2 text-center ${small ? "h-full p-1" : "h-[min(38dvh,320px)] p-8 md:aspect-square md:h-auto"}`}>
      <div className="flex flex-col items-center gap-2">
        <span className={small ? "text-brand-600 [&_svg]:size-6" : "text-brand-600 [&_svg]:size-14"}>{icon}</span>
        {!small && <span className="text-xs font-semibold uppercase tracking-wide text-ink-3">{title}</span>}
        {!small && lines.map((l) => <span key={l} className="max-w-xs text-lg font-semibold leading-snug">{l}</span>)}
      </div>
    </div>
  );
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getProductBySlug((await params).slug);
  if (!p || p.product.restricted) notFound();
  const loc = await getLocation();
  const vendorIds = await servingVendorIds(loc);
  const calls = p.product.rxRequired && (await doctorCallsOpen());
  const [avail, batch, alts, rows, eta] = await Promise.all([
    availability([p.product.id], vendorIds),
    nearestBatchInfo(p.product.id, vendorIds),
    p.compositionId ? sameComposition(p.compositionId, p.product.id, vendorIds) : [],
    crossSell({ id: p.product.id, categoryId: p.product.categoryId, brandId: p.product.brandId }, vendorIds),
    deliveryEta(),
  ]);
  const bought = await recentPurchaseCounts([p.product.id, ...[...alts, ...rows.flatMap((r) => r.items)].map((i) => i.id)]);
  const a = avail.get(p.product.id);
  const price = a?.price;
  const off = price ? Math.round((1 - Number(price) / Number(p.product.mrp)) * 100) : 0;
  const per = price ? unitPrice(p.product.packSize, Number(price)) : null;
  const myBought = boughtLabel(bought.get(p.product.id) ?? 0);
  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.product.name,
    sku: String(p.product.id),
    brand: p.brand ? { "@type": "Brand", name: p.brand } : undefined,
    category: p.category.name,
    offers: { "@type": "Offer", priceCurrency: "INR", price: price ?? p.product.mrp, availability: a ? "https://schema.org/InStock" : "https://schema.org/OutOfStock", url: `${SITE_URL}/medicine/${p.product.slug}` },
  };
  const crumbs = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Medicines", item: `${SITE_URL}/medicines` }, { "@type": "ListItem", position: 2, name: p.category.name, item: `${SITE_URL}/medicines/category/${p.category.slug}` }, { "@type": "ListItem", position: 3, name: p.product.name }] };

  // Gallery: the product image (or placeholder) plus information panels — never stock photos of another product.
  const slides: Slide[] = [
    {
      key: "main",
      label: "Product image",
      thumb: p.product.imageUrl ? <img src={p.product.imageUrl} alt="" className="size-full object-contain" /> : <ProductThumb name={p.product.name} form={p.product.form} className="h-full" />,
      full: p.product.imageUrl ? <img src={p.product.imageUrl} alt={p.product.name} className="h-[min(38dvh,320px)] w-full object-contain md:aspect-square md:h-auto" /> : <ProductThumb name={p.product.name} form={p.product.form} className="h-[min(38dvh,320px)] md:aspect-square md:h-auto [&_svg]:size-24" />,
    },
    { key: "pack", label: "Pack details", thumb: <InfoTile small icon={<PackageCheck />} title="" lines={[]} />, full: <InfoTile icon={<PackageCheck />} title="Pack" lines={[p.product.packSize, p.product.form]} /> },
  ];
  if (p.composition) slides.push({ key: "comp", label: "Composition", thumb: <InfoTile small icon={<FlaskConical />} title="" lines={[]} />, full: <InfoTile icon={<FlaskConical />} title="Composition" lines={[p.composition]} /> });
  slides.push({
    key: "rx",
    label: p.product.rxRequired ? "Prescription required" : "No prescription needed",
    thumb: <InfoTile small icon={p.product.rxRequired ? <FileText /> : <ShieldCheck />} title="" lines={[]} />,
    full: <InfoTile icon={p.product.rxRequired ? <FileText /> : <ShieldCheck />} title={p.product.rxRequired ? "Prescription medicine" : "Over the counter"} lines={[p.product.rxRequired ? "A pharmacist verifies your prescription before dispatch" : "No prescription needed", "Dispensed by a licensed pharmacy"]} />,
  });

  return (
    <div className="pb-[calc(1.75rem+var(--safe-bottom))] md:pb-0">
      <TrackRecentlyViewed id={p.product.id} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs) }} />
      <div className="rounded-3xl bg-white p-4 md:p-8">
        <div className="mb-5 flex items-center justify-between gap-3">
          <BackLink fallback={`/medicines/category/${p.category.slug}`} />
          <nav className="hidden truncate text-xs text-ink-3 sm:block" aria-label="Breadcrumb">
            <Link href="/medicines" className="hover:underline">Medicines</Link> / <Link href={`/medicines/category/${p.category.slug}`} className="hover:underline">{p.category.name}</Link>
          </nav>
        </div>
        <div className="grid gap-6 md:grid-cols-[1fr_1fr] xl:grid-cols-[1.1fr_1fr_360px] xl:gap-8">
          {/* Gallery */}
          <div className="md:sticky md:top-32 md:row-span-3 md:self-start xl:row-span-2">
            <Gallery slides={slides} />
          </div>

          {/* Title */}
          <div className="space-y-4 md:col-start-2 xl:row-start-1">
            {myBought && <span className="inline-block rounded bg-bg-2 px-2 py-1 text-sm font-medium text-ink-2">{myBought} bought in the last 24 hours</span>}
            <div>
              <h1 className="text-2xl font-bold leading-tight md:text-3xl">{p.product.name}</h1>
              <p className="mt-1 text-base text-ink-2">
                {p.product.packSize}
                {per && <> <span className="text-ink-3">•</span> {per}</>}
              </p>
              {p.brand && (
                <Link href={`/search?q=${encodeURIComponent(p.brand)}`} className="mt-2 inline-block text-base font-semibold underline underline-offset-2 hover:text-brand-600">
                  Shop all {p.brand}
                </Link>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {p.product.rxRequired ? <Badge tone="amber"><FileText className="size-3" /> Prescription required</Badge> : <Badge tone="green">OTC · no prescription needed</Badge>}
              {p.product.verified && <Badge tone="blue"><BadgeCheck className="size-3" /> Info reviewed</Badge>}
            </div>
          </div>

          {/* Buy box */}
          <div className="md:col-start-2 xl:col-start-3 xl:row-span-2 xl:row-start-1 xl:sticky xl:top-32 xl:self-start">
            <div className="rounded-2xl border border-line p-5 md:p-6">
              <BuyBox productId={p.product.id} available={!!a}>
                <div>
                  {price ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={off > 0 ? "rounded bg-[#ffe14d] px-1.5" : ""}><PriceTag value={price} big /></span>
                      {off > 0 && <span className="text-base text-danger line-through">MRP {inr(p.product.mrp)}</span>}
                      {off > 0 && <span className="rounded bg-bg-2 px-2 py-0.5 text-base font-semibold">{off}% off</span>}
                    </div>
                  ) : (
                    <div className="text-xl font-bold">MRP {inr(p.product.mrp)}</div>
                  )}
                  <p className="mt-1 text-xs text-ink-3">Inclusive of all taxes (GST {Number(p.product.gstPct)}%)</p>
                </div>
                <div className="space-y-1.5 text-sm">
                  {a && <EtaChip mins={eta} />}
                  <p>{!loc ? <OpenLocationLink>Set your location to check availability</OpenLocationLink> : a ? <span className="font-semibold text-brand-600">In stock at a pharmacy near you</span> : <span className="font-semibold text-danger">Not available near your location</span>}</p>
                  {/* Batches made by the product import have a made-up number and expiry date. */}
                  {batch && !batch.batchNo.startsWith("IMP-") && <p className="text-xs text-ink-3">Nearest batch {batch.batchNo} · expires {fmtDate(batch.expiry, false)}</p>}
                </div>
              </BuyBox>
            </div>
          </div>

          {/* Details */}
          <div className="space-y-4 md:col-start-2 xl:row-start-2">
            {p.product.rxRequired && (
              <div className="flex gap-3 rounded-xl bg-warn-bg p-3 text-sm text-warn">
                <ShieldAlert className="size-5 shrink-0" />
                <span>{calls ? "A prescription is needed. Upload it, or a doctor calls you after the order. " : "A valid prescription is required. A pharmacist verifies it before your order is dispatched. "}<Link className="font-semibold underline" href="/prescriptions/upload">Upload prescription</Link></span>
              </div>
            )}
            <dl className="space-y-3 text-sm">
              {p.composition && (
                <div>
                  <dt className="text-xs font-semibold uppercase text-ink-3">Composition</dt>
                  <dd className="font-medium">{p.composition}</dd>
                </div>
              )}
              {(p.brand || p.manufacturer) && (
                <div>
                  <dt className="text-xs font-semibold uppercase text-ink-3">Brand & manufacturer</dt>
                  <dd>{[p.brand, p.manufacturer].filter(Boolean).join(" · ")}</dd>
                </div>
              )}
              <div>
                <dt className="text-xs font-semibold uppercase text-ink-3">About</dt>
                <dd><ReadMore text={p.product.description ?? ""} /></dd>
              </div>
              {p.product.storage && <div className="flex items-start gap-2 text-ink-2"><Thermometer className="mt-0.5 size-4 shrink-0" /> {p.product.storage}</div>}
              <div className="flex items-start gap-2 text-ink-2"><PackageCheck className="mt-0.5 size-4 shrink-0" /> Dispensed by a licensed retail pharmacy. Check the batch number and expiry date on delivery.</div>
            </dl>
            {p.product.isDemo && <DemoNotice>Demo product with fictional brand data. Information must be verified from authoritative sources and reviewed by a qualified pharmacist before launch. This page does not provide dosage advice.</DemoNotice>}
          </div>

        </div>
      </div>

      <div className="mt-6 space-y-10 rounded-3xl bg-white p-4 md:p-8">
        {rows.map((r) => (
          <Carousel key={r.key} title={r.title} href={r.href}>
            {r.items.map((it) => <PlusCard key={it.id} p={it} bought={boughtLabel(bought.get(it.id) ?? 0)} />)}
          </Carousel>
        ))}
        {alts.length > 0 && (
          <Carousel title="Same composition" note="For information only. Don't switch prescription medicines without your doctor's or pharmacist's advice — we never substitute them automatically.">
            {alts.map((it) => <PlusCard key={it.id} p={it} bought={boughtLabel(bought.get(it.id) ?? 0)} />)}
          </Carousel>
        )}
        {p.product.rxRequired && rows.length > 0 && <p className="text-xs text-ink-3">Suggestions are for convenience only. Prescription medicines are never substituted without your doctor&apos;s or pharmacist&apos;s advice.</p>}
      </div>

      <div className="fixed inset-x-0 bottom-[calc(var(--bottom-nav-h)+var(--safe-bottom))] z-30 flex items-center justify-between gap-3 border-t border-line bg-white px-4 py-2.5 md:hidden">
        <div>
          <div className="text-base font-bold">{price ? inr(price) : `MRP ${inr(p.product.mrp)}`}</div>
          <div className="text-[11px] text-ink-3">{p.product.packSize}</div>
        </div>
        <AddToCart productId={p.product.id} disabled={!a} size="lg" className="w-40" />
      </div>
    </div>
  );
}
