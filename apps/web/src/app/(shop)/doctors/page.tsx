import { HOME_CITY } from "@/lib/home-city";
import { DoctorList } from "@/components/shop/doctor-list";
import { listKey } from "@/lib/lists/key";
import { loadDoctors } from "@/lib/lists/shop";
import { getLocation } from "@/lib/location";
import { getImages } from "@/lib/storefront";
import { imageFor, listSpecializations } from "@medical/core";
import { RoundLink } from "@/components/shop/round-link";
import { Search } from "lucide-react";
import Link from "next/link";

export const metadata = { title: "Find doctors near you", description: "Search doctors by specialty, location and availability. Book clinic appointments.", alternates: { canonical: "/doctors" } };

export default async function Doctors({ searchParams }: { searchParams: Promise<{ spec?: string; q?: string; km?: string }> }) {
  const sp = await searchParams;
  const loc = await getLocation();
  const filter = { spec: sp.spec, q: sp.q, km: sp.km, near: true };
  const [specs, first, images] = await Promise.all([listSpecializations(), loadDoctors(filter, 0), getImages()]);
  return (
    <div className="space-y-4">
      <div className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-[#2f7bd0] to-info p-5 text-white md:p-8">
        {/* eslint-disable-next-line @next/next/no-img-element -- static SVG */}
        <img src="/health/doctors/general-physician.svg" alt="" className="absolute -right-2 top-1 -z-10 w-32 opacity-95 md:right-12 md:w-52" />
        <h1 className="max-w-[66%] text-2xl font-extrabold leading-tight tracking-tight md:text-4xl">Find doctors{loc ? " near you" : ` in ${HOME_CITY.name}`}</h1>
        <p className="mt-1.5 max-w-[60%] text-sm text-white/90 md:text-base">Book a clinic visit. You pay at the clinic.</p>
        <form className="mt-4 flex h-12 max-w-xl items-center gap-2.5 rounded-2xl bg-white pl-4 pr-1 text-ink focus-within:ring-4 focus-within:ring-white/40 md:h-14">
          <Search className="size-5 shrink-0 text-info" aria-hidden />
          <input name="q" defaultValue={sp.q} aria-label="Search doctors" placeholder="Doctor or clinic" className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink-3" />
          {sp.spec && <input type="hidden" name="spec" value={sp.spec} />}
          <button className="h-10 rounded-xl bg-info px-4 text-sm font-semibold text-white md:h-12">Search</button>
        </form>
      </div>
      <nav aria-label="Specialties" className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4">
        {specs.map((s) => <RoundLink key={s.id} tone="info" name={s.name} on={sp.spec === s.slug} href={sp.spec === s.slug ? "/doctors" : `/doctors?spec=${s.slug}`} art={imageFor(images, `specialty:${s.slug}`) ?? "/health/doctors/general-physician.svg"} />)}
      </nav>
      {loc && (
        <div className="flex gap-2 text-sm">
          {[2, 5, 10].map((k) => <Link key={k} href={`/doctors?${new URLSearchParams({ ...(sp.spec ? { spec: sp.spec } : {}), km: String(k) })}`} className={`flex min-h-9 items-center rounded-full whitespace-nowrap border px-3 font-medium sm:px-4 ${sp.km === String(k) ? "border-info bg-info-bg" : "border-line bg-white"}`}>Within {k} km</Link>)}
        </div>
      )}
      <DoctorList id={listKey(filter, loc)} first={first} load={loadDoctors.bind(null, filter)} />
    </div>
  );
}
