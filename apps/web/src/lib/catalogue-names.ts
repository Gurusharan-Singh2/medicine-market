import "server-only";
import { brands, compositions, db, manufacturers } from "@medical/database";
import { eq } from "drizzle-orm";

export function slugify(input: string, maxLen: number): string {
  const s = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen)
    .replace(/-+$/, "");
  return s || "item";
}

export function truncate(input: string, maxLen: number): string {
  const s = input.trim();
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

/** The brand with this name; a new one is added. */
export async function upsertBrand(rawName: string): Promise<number | null> {
  const name = truncate(rawName, 100);
  if (!name) return null;
  const slug = slugify(name, 100);
  const [existing] = await db.select({ id: brands.id }).from(brands).where(eq(brands.slug, slug)).limit(1);
  if (existing) return existing.id;
  const [inserted] = await db.insert(brands).values({ name, slug }).onDuplicateKeyUpdate({ set: { name } });
  if (inserted.insertId) return Number(inserted.insertId);
  const [refetched] = await db.select({ id: brands.id }).from(brands).where(eq(brands.slug, slug)).limit(1);
  return refetched?.id ?? null;
}

export async function upsertComposition(rawName: string): Promise<number> {
  const name = truncate(rawName, 160);
  await db.insert(compositions).values({ name }).onDuplicateKeyUpdate({ set: { name } });
  const [c] = await db.select({ id: compositions.id }).from(compositions).where(eq(compositions.name, name)).limit(1);
  return c!.id;
}

export async function upsertManufacturer(rawName: string): Promise<number | null> {
  const name = truncate(rawName, 140);
  if (!name) return null;
  await db.insert(manufacturers).values({ name }).onDuplicateKeyUpdate({ set: { name } });
  const [m] = await db.select({ id: manufacturers.id }).from(manufacturers).where(eq(manufacturers.name, name)).limit(1);
  return m!.id;
}
