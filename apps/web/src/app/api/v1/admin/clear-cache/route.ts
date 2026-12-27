import { revalidatePath } from "next/cache";
import { z } from "zod";
import { clearSettingsCache, invalidate, logger } from "@medical/core";
import { route } from "@/lib/api";

export const runtime = "nodejs";

const bodySchema = z.object({
  prefix: z.string().max(100).optional().default(""),
});

export const POST = route(
  { roles: ["admin"], permission: "settings.manage", body: bodySchema },
  async ({ user, body }) => {
    const prefix = body.prefix.trim();
    const counts = await invalidate(prefix);
    if (!prefix) clearSettingsCache();
    revalidatePath("/", "layout");
    logger.info({ userId: user?.id, prefix, ...counts }, "admin cleared cache");
    return { ok: true, prefix, ...counts };
  },
);
