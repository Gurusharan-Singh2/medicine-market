import { intParam, route } from "@/lib/api";
import { attachLabReport, badRequest, saveFile, validateUpload } from "@medical/core";

export const POST = route({ roles: ["lab"] }, async ({ user, params, req }) => {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw badRequest("Choose the report file");
  const buf = Buffer.from(await file.arrayBuffer());
  const v = validateUpload(buf, file.type);
  if (!v.ok) throw badRequest(v.error);
  const key = await saveFile("lab-reports", buf, v.ext);
  await attachLabReport({ id: user!.id, role: user!.role }, intParam(params.id), key, v.mime);
  return { ok: true };
});
