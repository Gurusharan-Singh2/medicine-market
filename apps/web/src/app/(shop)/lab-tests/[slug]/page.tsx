import { Card, DemoNotice } from "@/components/ui";
import { currentUser } from "@/lib/api";
import { getLocation } from "@/lib/location";
import { readPicked } from "@/lib/login-reason";
import { inr, SITE_URL } from "@/lib/utils";
import { addressComplete, labsForTest } from "@medical/core";
import { addresses, db, labTests } from "@medical/database";
import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LabBooking } from "./booking";

async function load(slug: string) {
  const [t] = await db.select().from(labTests).where(eq(labTests.slug, slug)).limit(1);
  return t;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const t = await load((await params).slug);
  return t ? { title: `${t.name} — book online`, description: `Book ${t.name} with home sample collection. Compare labs and prices.`, alternates: { canonical: `/lab-tests/${t.slug}` } } : {};
}

export default async function LabTest({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await load((await params).slug);
  if (!t) notFound();
  const loc = await getLocation();
  const labs = await labsForTest(t.id, loc);
  const user = await currentUser();
  const addr = user ? await db.select().from(addresses).where(eq(addresses.userId, user.id)).orderBy(desc(addresses.isDefault)) : [];
  const ld = { "@context": "https://schema.org", "@type": "MedicalTest", name: t.name, usedToDiagnose: undefined, url: `${SITE_URL}/lab-tests/${t.slug}` };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <div className="space-y-3">
        <h1 className="text-xl font-bold">{t.name}</h1>
        <Card className="space-y-2 p-4 text-sm">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-bg-2 p-2"><div className="text-xs text-ink-3">Parameters</div><b>{t.parameters}</b></div>
            <div className="rounded-lg bg-bg-2 p-2"><div className="text-xs text-ink-3">Sample</div><b>{t.sampleType}</b></div>
            <div className="rounded-lg bg-bg-2 p-2"><div className="text-xs text-ink-3">Report</div><b>{t.reportHours} hrs</b></div>
          </div>
          {t.preparation && <p><b>Preparation:</b> {t.preparation}. Follow your doctor&apos;s or the lab&apos;s instructions.</p>}
          <p className="text-ink-2">{t.description}</p>
          {t.includes && (
            <div>
              <b>Includes</b>
              <ul className="mt-1 list-disc pl-5 text-ink-2">{t.includes.map((i) => <li key={i}>{i}</li>)}</ul>
            </div>
          )}
          <p className="text-xs text-ink-3">MRP {inr(t.mrp)}</p>
        </Card>
        {t.isDemo && <DemoNotice>Demo test listing with fictional laboratories.</DemoNotice>}
      </div>
      <LabBooking picked={readPicked(await searchParams)} test={{ id: t.id, name: t.name }} labs={labs} loggedIn={!!user} addresses={addr.filter(addressComplete).map((a) => ({ id: a.id, text: `${a.label}: ${a.line1}, ${a.city}` }))} />
    </div>
  );
}
