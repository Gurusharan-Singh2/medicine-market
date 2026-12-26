import { invalidate, recordLog, syncProductsToMongo } from "@medical/core";
import { route } from "@/lib/api";

export const runtime = "nodejs";
export const maxDuration = 60;

export const POST = route(
  { roles: ["admin"], permission: "catalog.manage" },
  async ({ user }) => {
    const result = await syncProductsToMongo();
    const cache = await invalidate("");
    recordLog("info", "admin synced products to MongoDB", {
      userId: user?.id,
      ...result,
      ...cache,
    });
    return { ok: true, ...result, ...cache };
  },
);
