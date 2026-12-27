"use client";
import { useAdminSave } from "@/components/portal/use-admin-save";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

export interface SectionTab { id: number; name: string; active: boolean; count?: number }

/** Chooses the section of the whole page: its list and its uploads. */
export function SectionTabs({ sections, current }: { sections: SectionTab[]; current: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Section" className="flex gap-1 overflow-x-auto border-b border-line">
      {sections.map((s) => (
        <Link key={s.id} href={`${path}?section=${s.id}`} aria-current={s.id === current ? "page" : undefined} className={cn("-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-semibold", s.id === current ? "border-brand-600 text-brand-700" : "border-transparent text-ink-3 hover:text-ink")}>
          {s.name}{s.count !== undefined && ` (${s.count})`}{!s.active && <span className="ml-1.5 rounded-full bg-bg-2 px-2 py-0.5 text-xs font-medium text-ink-3">not in the shop yet</span>}
        </Link>
      ))}
    </nav>
  );
}

const box = "h-10 rounded-[10px] border border-line bg-white px-3 text-sm font-semibold focus:border-brand-500 focus:outline-none";

/** The same choice inside an upload form. */
export function SectionSelect({ sections, current }: { sections: SectionTab[]; current: number }) {
  const path = usePathname();
  const router = useRouter();
  return (
    <label className="block text-sm font-medium text-ink-2">Section
      <select className={cn(box, "mt-1 block w-full")} value={current} onChange={(e) => router.push(`${path}?section=${e.target.value}`)}>
        {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    </label>
  );
}

/** Moves one store to another section. */
export function StoreSection({ vendorId, sections, current, name }: { vendorId: number; sections: SectionTab[]; current: number; name: string }) {
  const { save, busy } = useAdminSave();
  return (
    <label className="flex items-center gap-2 text-xs font-medium text-ink-3">Section
      <select aria-label={`Section of ${name}`} className={cn(box, "h-8 px-2 text-xs")} disabled={busy} value={current} onChange={(e) => void save({ action: "vendor.section", vendorId, sectionId: Number(e.target.value) }, `${name} moved to ${sections.find((s) => s.id === Number(e.target.value))?.name}`)}>
        {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    </label>
  );
}
