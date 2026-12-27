import "server-only";
import { db, SECTION, sections } from "@medical/database";
import { asc } from "drizzle-orm";

export interface SectionOption { id: number; name: string; active: boolean }

/** All sections for an admin page, and the one that is open (?section=…; medicine without it). */
export async function adminSections(param: string | undefined): Promise<{ all: SectionOption[]; current: SectionOption }> {
  const all = await db.select({ id: sections.id, name: sections.name, active: sections.active }).from(sections).orderBy(asc(sections.sortOrder), asc(sections.id));
  return { all, current: all.find((s) => String(s.id) === param) ?? all.find((s) => s.id === SECTION.medicine) ?? all[0]! };
}
