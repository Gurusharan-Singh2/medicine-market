import { route } from "@/lib/api";
import { badRequest, forbidden, saveFile, validateUpload } from "@medical/core";
import { db, vendorDocuments, vendors } from "@medical/database";
import { eq } from "drizzle-orm";

export const POST = route({ roles: ["vendor"] }, async ({ user, req }) => {
  const [v] = await db.select({ id: vendors.id }).from(vendors).where(eq(vendors.userId, user!.id)).limit(1);
  if (!v) throw forbidden();
  const form = await req.formData();
  const file = form.get("file");
  const type = String(form.get("type") ?? "kyc").slice(0, 40);
  if (!(file instanceof File)) throw badRequest("Choose a file");
  const buf = Buffer.from(await file.arrayBuffer());
  const val = validateUpload(buf, file.type);
  if (!val.ok) throw badRequest(val.error);
  const key = await saveFile("kyc", buf, val.ext);
  await db.insert(vendorDocuments).values({ vendorId: v.id, type, storageKey: key });
  return { ok: true };
});
