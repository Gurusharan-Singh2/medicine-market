import { route } from "@/lib/api";
import { importStore } from "@/lib/store-import";
import { badRequest } from "@medical/core";
import { db, sections } from "@medical/database";
import { eq } from "drizzle-orm";
import { z } from "zod";

export const maxDuration = 60;

/**
 * Adds stores from a file (admin → Stores), a few at a time. Each line is checked on its own.
 * The passwords are in this answer only: we keep just their hash.
 */
export const POST = route(
  { roles: ["admin"], permission: "vendors.verify", body: z.object({ sectionId: z.number().int().positive(), rows: z.array(z.record(z.string().max(40), z.string().max(1000))).min(1).max(20) }) },
  async ({ body, user, ip }) => {
    const [section] = await db.select().from(sections).where(eq(sections.id, body.sectionId)).limit(1);
    if (!section) throw badRequest("Choose a section");
    const added = [];
    const errors: { row: number; message: string }[] = [];
    for (const [i, r] of body.rows.entries()) {
      try {
        added.push(await importStore(r, section, user!, ip));
      } catch (e) {
        // Our own messages are short; a failed query would show its values.
        const m = (e as Error).message;
        errors.push({ row: i, message: m.length < 160 && !m.startsWith("Failed query") ? m : "could not be saved" });
      }
    }
    return { added, errors };
  },
);
