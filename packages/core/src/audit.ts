import { describeError, logger } from "./logger";
import { auditLogs, db } from "@medical/database";

export interface Actor {
  id: number;
  role: string;
}

export async function audit(actor: Actor | null, action: string, entity: string, entityId: string | number | null, meta?: Record<string, unknown>, ip?: string) {
  try {
    await db.insert(auditLogs).values({ actorId: actor?.id ?? null, actorRole: actor?.role ?? null, action, entity, entityId: entityId === null ? null : String(entityId), meta: meta ?? null, ip: ip ?? null });
  } catch (e) {
    logger.error({ err: describeError(e) }, "audit failed");
  }
}
