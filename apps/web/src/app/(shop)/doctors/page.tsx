import { DoctorList } from "@/components/shop/doctor-list";
import { listKey } from "@/lib/lists/key";
import { loadDoctors } from "@/lib/lists/shop";
import { getLocation } from "@/lib/location";
import { listSpecializations } from "@medical/core";
import Link from "next/link";

export const metadata = { title: "Find doctors near you", description: "Search doctors by specialty, location and availability. Book clinic appointments.", alternates: { canonical: "/doctors" } };

export default async function Doctors({ searchParams }: { searchParams: Promise<{ spec?: string; q?: string; km?: string }> }) {
  const sp = await searchParams;
  const loc = await getLocation();
  const filter = { spec: sp.spec, q: sp.q, km: sp.km, near: true };
  const [specs, first] = await Promise.all([listSpecializations(), loadDoctors(filter, 0)]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Find doctors{loc ? " near you" : " in Lucknow"}</h1>
      <form className="flex gap-2"><input name="q" defaultValue={sp.q} placeholder="Doctor or clinic name" className="h-10 flex-1 rounded-xl border border-line px-3 text-sm" />{sp.spec && <input type="hidden" name="spec" value={sp.spec} />}<button className="rounded-xl bg-info px-4 text-sm font-semibold text-white">Search</button></form>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {specs.map((s) => (
          <Link key={s.id} href={sp.spec === s.slug ? "/doctors" : `/doctors?spec=${s.slug}`} className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold ${sp.spec === s.slug ? "border-info bg-info-bg text-info" : "border-line bg-white"}`}>{s.name}</Link>
        ))}
      </div>
      {loc && (
        <div className="flex gap-2 text-xs">
          {[2, 5, 10].map((k) => <Link key={k} href={`/doctors?${new URLSearchParams({ ...(sp.spec ? { spec: sp.spec } : {}), km: String(k) })}`} className={`rounded-full border px-3 py-1 ${sp.km === String(k) ? "border-info bg-info-bg" : "border-line bg-white"}`}>Within {k} km</Link>)}
        </div>
      )}
      <DoctorList id={listKey(filter, loc)} first={first} load={loadDoctors.bind(null, filter)} />
      <p className="text-xs text-ink-3">Online video consultation is planned as a future module.</p>
    </div>
  );
}
