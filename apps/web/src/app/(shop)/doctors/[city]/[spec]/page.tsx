import { DoctorList } from "@/components/shop/doctor-list";
import { listKey } from "@/lib/lists/key";
import { loadDoctors } from "@/lib/lists/shop";
import { listSpecializations } from "@medical/core";
import { db, cities } from "@medical/database";
import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

async function resolve(city: string, spec: string) {
  const [c] = await db.select().from(cities).where(eq(cities.slug, city)).limit(1);
  const s = (await listSpecializations()).find((x) => x.slug === spec);
  return c && s ? { c, s } : null;
}

export async function generateMetadata({ params }: { params: Promise<{ city: string; spec: string }> }): Promise<Metadata> {
  const p = await params;
  const r = await resolve(p.city, p.spec);
  return r ? { title: `${r.s.name}s in ${r.c.name}`, description: `Find verified ${r.s.name.toLowerCase()}s in ${r.c.name}. Compare fees and book appointments.`, alternates: { canonical: `/doctors/${p.city}/${p.spec}` } } : {};
}

export default async function CitySpec({ params }: { params: Promise<{ city: string; spec: string }> }) {
  const p = await params;
  const r = await resolve(p.city, p.spec);
  if (!r) notFound();
  const filter = { city: p.city, spec: p.spec };
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{r.s.name}s in {r.c.name}</h1>
      <DoctorList id={listKey(filter)} first={await loadDoctors(filter, 0)} load={loadDoctors.bind(null, filter)} />
    </div>
  );
}
