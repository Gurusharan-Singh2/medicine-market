import { Badge, Card, DemoNotice } from "@/components/ui";
import { currentUser } from "@/lib/api";
import { readPicked } from "@/lib/login-reason";
import { inr, SITE_URL } from "@/lib/utils";
import { getDoctor } from "@medical/core";
import { BadgeCheck, Languages, MapPin, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppointmentBooking } from "./booking";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const d = await getDoctor((await params).slug);
  return d ? { title: `${d.name} — ${d.specialization} in ${d.city}`, description: `${d.name}, ${d.qualifications}. ${d.experienceYears} years experience. ${d.clinicName}.`, alternates: { canonical: `/doctor/${d.slug}` } } : {};
}

export default async function DoctorProfile({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const d = await getDoctor((await params).slug);
  if (!d) notFound();
  const user = await currentUser();
  const ld = { "@context": "https://schema.org", "@type": "Physician", name: d.name, medicalSpecialty: d.specialization, address: { "@type": "PostalAddress", streetAddress: d.clinicAddress, addressLocality: d.city, addressCountry: "IN" }, url: `${SITE_URL}/doctor/${d.slug}` };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <div className="space-y-3">
        <nav className="text-xs text-ink-3"><Link href="/doctors">Doctors</Link> / <Link href={`/doctors/${d.citySlug}/${d.specializationSlug}`}>{d.specialization}s in {d.city}</Link></nav>
        <Card className="flex gap-4 p-4">
          <span className="grid size-20 shrink-0 place-items-center rounded-full bg-info-bg text-2xl font-bold text-info">{d.name.replace("Dr. ", "").slice(0, 1)}</span>
          <div className="text-sm">
            <h1 className="flex items-center gap-1 text-lg font-bold">{d.name} {d.verificationStatus === "verified" && <BadgeCheck className="size-5 text-info" />}</h1>
            <div className="text-ink-2">{d.specialization} · {d.experienceYears} years experience</div>
            <div className="text-ink-3">{d.qualifications}</div>
            <div className="mt-1 text-xs text-ink-3">Reg. no. {d.registrationNo}</div>
            {d.verificationStatus === "verified" && <Badge tone="blue" className="mt-1">Credentials verified by admin</Badge>}
          </div>
        </Card>
        <Card className="space-y-2 p-4 text-sm">
          <div className="flex gap-2"><MapPin className="size-4 text-ink-3" /> <span><b>{d.clinicName}</b><br />{d.clinicAddress}</span></div>
          <div className="flex gap-2"><Languages className="size-4 text-ink-3" /> {d.languages}</div>
          {d.clinicPhone && <a href={`tel:${d.clinicPhone}`} className="flex gap-2 font-semibold text-info"><Phone className="size-4" /> Contact clinic</a>}
          <div>Consultation fee: <b>{inr(d.fee)}</b> (payable at the clinic)</div>
          {d.about && <p className="text-ink-2">{d.about}</p>}
        </Card>
        {d.isDemo && <DemoNotice>Fictional demonstration profile — not a real doctor.</DemoNotice>}
      </div>
      <AppointmentBooking picked={readPicked(await searchParams)} doctorId={d.id} loggedIn={!!user} phone={user?.phone ?? ""} name={user?.name ?? ""} />
    </div>
  );
}
