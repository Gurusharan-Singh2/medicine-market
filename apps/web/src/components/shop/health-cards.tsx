import { getImages } from "@/lib/storefront";
import { cn, inr } from "@/lib/utils";
import { imageFor, type listLabTests, type listPosts, type searchDoctors } from "@medical/core";
import { ArrowRight, BadgeCheck, Clock, FlaskConical, MapPin } from "lucide-react";
import Link from "next/link";

/**
 * Home-page cards for lab tests, health packages, doctors and articles. Pictures come from the backend
 * (`imageFor`: an admin upload, else the built-in one); only the background tints are set here.
 */
type LabTest = Awaited<ReturnType<typeof listLabTests>>[number];
type Doctor = Awaited<ReturnType<typeof searchDoctors>>[number];
type Post = Awaited<ReturnType<typeof listPosts>>[number];

const CARD = "group flex overflow-hidden rounded-2xl border border-[#dfe4e8] bg-white transition duration-200 hover:-translate-y-0.5 hover:shadow-pop active:scale-[0.985]";
const PILL = "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white";
const ZOOM = "transition-transform duration-300 group-hover:scale-105";

function Art({ src, className, w = 120, h = 120 }: { src: string; className?: string; w?: number; h?: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- static SVG or uploaded photo, nothing to optimise
  return <img src={src} alt="" width={w} height={h} loading="lazy" decoding="async" className={className} />;
}

function Price({ price, mrp, from }: { price: string | null; mrp: string; from?: boolean }) {
  const now = Number(price ?? mrp);
  const off = Math.round((1 - now / Number(mrp)) * 100);
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        {from && price && <span className="text-xs text-ink-3">From</span>}
        <span className="text-base font-extrabold">{inr(now)}</span>
        {off > 0 && <span className="text-xs text-danger line-through">{inr(mrp)}</span>}
      </div>
      {off > 0 && <div className="text-xs font-bold text-brand-600">{off}% off</div>}
    </div>
  );
}

/* ---------------------------------------------------------------- lab tests */

const LAB_TINT: Record<string, string> = {
  blood: "bg-[#fdecec]", diabetes: "bg-[#e6f3f8]", thyroid: "bg-[#f1ecfb]", heart: "bg-[#fdebee]", liver: "bg-[#fbeee6]", kidney: "bg-[#fff3e0]", urine: "bg-[#fff8dd]", vitamins: "bg-[#fff2dc]",
  infection: "bg-[#e8f6ee]", hormones: "bg-[#f1ecfb]", bone: "bg-[#eaf2f9]", stool: "bg-[#eaf2f9]",
};

/** Own picture for a test (`lab:<test slug>`), then two built-in special cases, then the picture of its category. */
function labArt(images: Record<string, string>, t: LabTest) {
  const cat = t.category.toLowerCase();
  const own = images[`lab:${t.slug}`];
  if (own) return [own, LAB_TINT[cat] ?? "bg-[#eaf2f9]"];
  if (/hba1c/i.test(t.name) && !images["lab:diabetes"]) return ["/health/labs/hba1c.svg", "bg-[#fdecec]"];
  if (/vitamin d/i.test(t.name) && !images["lab:vitamins"]) return ["/health/labs/vitamin-d.svg", "bg-[#fff8dd]"];
  return [imageFor(images, `lab:${cat}`) ?? "/health/labs/blood.svg", LAB_TINT[cat] ?? "bg-[#eaf2f9]"];
}

/** `grid`: as wide as its column, for the list pages; else the fixed width of the rows on the home page. */
export async function LabTestCard({ test: t, grid }: { test: LabTest; grid?: boolean }) {
  const [src, tint] = labArt(await getImages(), t);
  return (
    <Link href={`/lab-tests/${t.slug}`} className={cn(CARD, "flex-col", grid ? "h-full" : "w-[212px] shrink-0 snap-start sm:w-60")}>
      <div className={cn("relative grid h-32 place-items-center", tint)}>
        {grid && t.popular && <span className="absolute left-2.5 top-2.5 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-teal-600">Popular</span>}
        <Art src={src!} className={cn("size-[104px] object-contain", ZOOM)} />
      </div>
      <div className="flex flex-1 flex-col p-3.5">
        <h3 className="line-clamp-2 min-h-10 text-sm font-bold leading-5">{t.name}</h3>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-2">
          <span className="flex items-center gap-1"><FlaskConical className="size-3.5 text-teal-600" aria-hidden /> {t.parameters} parameter{t.parameters > 1 ? "s" : ""}</span>
          <span className="flex items-center gap-1"><Clock className="size-3.5 text-teal-600" aria-hidden /> Report in {t.reportHours}h</span>
        </div>
        {grid && t.preparation && <p className="mt-2 line-clamp-2 text-xs text-warn">{t.preparation}</p>}
        <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-3">
          <Price price={t.minPrice} mrp={t.mrp} from />
          <span className={cn(PILL, "bg-teal-600")}>Book</span>
        </div>
      </div>
    </Link>
  );
}

/* ---------------------------------------------------------- health packages */

const PACKAGE_ART: [match: RegExp, file: string, card: string, panel: string][] = [
  [/diabet/i, "diabetes", "bg-[#ecf3fc]", "bg-[#c8dcf6]"],
  [/heart|cardiac/i, "heart", "bg-[#fdeff1]", "bg-[#f8d0d6]"],
  [/thyroid/i, "thyroid", "bg-[#f4effc]", "bg-[#dccff4]"],
  [/women/i, "womens", "bg-[#fdeff4]", "bg-[#f8cfdd]"],
  [/senior|elder/i, "senior", "bg-[#fbf4e8]", "bg-[#f0dcb8]"],
  [/fever|infection/i, "fever", "bg-[#fdf1ea]", "bg-[#f8d5c2]"],
  [/vitamin/i, "vitamin", "bg-[#fff8e8]", "bg-[#ffe3a0]"],
  [/kidney/i, "kidney", "bg-[#fcf0ee]", "bg-[#f2d0ca]"],
  [/advanced/i, "advanced", "bg-[#eaf6f6]", "bg-[#bfe3e3]"],
];

export async function PackageCard({ pack: t }: { pack: LabTest }) {
  const own = (await getImages())[`package:${t.slug}`];
  const [, file, card, panel] = PACKAGE_ART.find(([m]) => m.test(t.name)) ?? [null, "essential", "bg-[#eef8f2]", "bg-[#c9e8d6]"];
  const includes = t.includes ?? [];
  const short = includes.slice(0, 2).map((x) => x.replace(/\s*\(.*\)$/, ""));
  return (
    <Link href={`/lab-tests/${t.slug}`} className={cn(CARD, "relative min-h-56 border-black/5", card)}>
      <span className={cn("absolute inset-y-0 right-0 w-[42%] rounded-tl-[45%_100%]", panel)} aria-hidden />
      <Art src={own ?? `/health/packages/${file}.svg`} w={320} h={220} className={cn("absolute bottom-3 right-0 w-[46%]", ZOOM)} />
      <div className="relative flex w-[60%] flex-col items-start p-4 sm:p-5">
        <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-teal-600">{includes.length} tests · {t.parameters} parameters</span>
        <h3 className="mt-2.5 text-base font-extrabold leading-tight tracking-tight sm:text-lg">{t.name}</h3>
        {short.length > 0 && <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-2">{short.join(", ")}{includes.length > short.length && ` +${includes.length - short.length} more`}</p>}
        <div className="mt-auto pt-3"><Price price={t.minPrice} mrp={t.mrp} from /></div>
        <span className={cn(PILL, "mt-2.5 bg-ink px-4 py-2")}>Book package</span>
      </div>
    </Link>
  );
}

/* ------------------------------------------------------------------ doctors */

/** Doctors without an uploaded photo get a picture of their specialty, never a made-up face. */
const SPECIALTY_TINT: Record<string, string> = {
  paediatrician: "bg-[#e3f5f6]", gynaecologist: "bg-[#fdebf2]", dermatologist: "bg-[#fdeef3]", cardiologist: "bg-[#fdebee]", diabetologist: "bg-[#e6f3f8]", dentist: "bg-[#e0f3f7]", psychiatrist: "bg-[#edecfb]", gastroenterologist: "bg-[#fdeeea]",
};

export async function DoctorCard({ doctor: d, grid }: { doctor: Doctor; grid?: boolean }) {
  const images = await getImages();
  const src = imageFor(images, `specialty:${d.specializationSlug}`) ?? "/health/doctors/general-physician.svg";
  const tint = SPECIALTY_TINT[d.specializationSlug] ?? "bg-[#e6f0fb]";
  return (
    <Link href={`/doctor/${d.slug}`} className={cn(CARD, "flex-col", grid ? "h-full" : "w-[232px] shrink-0 snap-start sm:w-64")}>
      <div className={cn("relative grid h-32 place-items-center overflow-hidden", tint)}>
        {d.photoUrl ? <Art src={d.photoUrl} className={cn("absolute inset-0 size-full object-cover object-top", ZOOM)} /> : <Art src={src} className={cn("size-[104px] object-contain", ZOOM)} />}
        <span className="absolute left-3 top-3 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-ink-2">{d.experienceYears} yrs exp</span>
        {grid && d.isDemo && <span className="absolute bottom-2 right-2 rounded-full bg-ink/70 px-2 py-0.5 text-[10px] font-semibold text-white">Demo profile</span>}
      </div>
      <div className="flex flex-1 flex-col p-3.5">
        <h3 className="flex items-center gap-1 text-[15px] font-bold">
          <span className="truncate">{d.name}</span>
          {d.verificationStatus === "verified" && <BadgeCheck className="size-4 shrink-0 text-info" aria-label="Verified" />}
        </h3>
        <div className="text-[13px] font-medium text-info">{d.specialization}</div>
        <div className="mt-1.5 flex items-center gap-1 text-xs text-ink-3">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">{d.clinicName}</span>
          {d.distanceKm !== null && <span className="shrink-0">· {d.distanceKm} km</span>}
        </div>
        <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-3">
          <div>
            <div className="text-base font-extrabold leading-tight">{inr(d.fee)}</div>
            <div className="text-xs text-ink-3">Consultation</div>
          </div>
          <span className={cn(PILL, "bg-info")}>Book visit</span>
        </div>
      </div>
    </Link>
  );
}

/* ----------------------------------------------------------------- articles */

/** The picture of an article: its own, or the one of its category. */
export const articleCover = async (p: { imageUrl: string | null; categorySlug: string }) =>
  p.imageUrl ?? imageFor(await getImages(), `article:${p.categorySlug}`) ?? "/health/articles/general-health.svg";

export async function ArticleCard({ post: p, meta }: { post: Post; meta?: string }) {
  const cover = await articleCover(p);
  return (
    <Link href={`/wellness/${p.slug}`} className={cn(CARD, "flex-col")}>
      <div className="relative aspect-video overflow-hidden bg-bg-2">
        <Art src={cover} w={320} h={180} className={cn("size-full object-cover", ZOOM)} />
        <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-brand-700">{p.category}</span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-2 text-[15px] font-bold leading-snug">{p.title}</h3>
        <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-ink-3">{p.excerpt}</p>
        {meta && <p className="mt-2 text-xs text-ink-3">{meta}</p>}
        <span className="mt-auto flex items-center gap-1 pt-3 text-[13px] font-semibold text-brand-600">
          Read article <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
        </span>
      </div>
    </Link>
  );
}
