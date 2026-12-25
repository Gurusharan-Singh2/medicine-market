/**
 * Private file storage. Files live outside the public web root (STORAGE_DIR) and are only served through
 * authorised API routes. The adapter interface allows swapping in S3/MinIO later (docs/integrations.md).
 */
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomToken } from "./crypto";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED: Record<string, { ext: string; magic: (b: Buffer) => boolean }> = {
  "image/jpeg": { ext: "jpg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { ext: "png", magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  "image/webp": { ext: "webp", magic: (b) => b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP" },
  "application/pdf": { ext: "pdf", magic: (b) => b.subarray(0, 5).toString() === "%PDF-" },
};

export function storageDir() {
  return path.resolve(process.env.STORAGE_DIR ?? path.join(process.cwd(), ".storage", "private"));
}

export function validateUpload(buf: Buffer, declaredMime: string): { ok: true; mime: string; ext: string } | { ok: false; error: string } {
  if (buf.length === 0) return { ok: false, error: "Empty file" };
  if (buf.length > MAX_UPLOAD_BYTES) return { ok: false, error: "File is larger than 5 MB" };
  const match = Object.entries(ALLOWED).find(([, v]) => v.magic(buf));
  if (!match) return { ok: false, error: "Only JPG, PNG, WEBP or PDF files are allowed" };
  const [mime, v] = match;
  if (declaredMime && declaredMime !== mime && !(declaredMime === "image/jpg" && mime === "image/jpeg")) return { ok: false, error: "File type does not match its content" };
  return { ok: true, mime, ext: v.ext };
}

export async function saveFile(kind: "prescriptions" | "lab-reports" | "kyc" | "delivery-proof", buf: Buffer, ext: string): Promise<string> {
  const now = new Date();
  const key = `${kind}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomToken(18)}.${ext}`;
  const full = path.join(storageDir(), key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, buf, { mode: 0o600 });
  return key;
}

export async function loadFile(key: string): Promise<Buffer> {
  if (!/^[a-z-]+\/\d{4}\/\d{2}\/[A-Za-z0-9_-]+\.(jpg|png|webp|pdf)$/.test(key)) throw new Error("Invalid storage key");
  return readFile(path.join(storageDir(), key));
}

export async function deleteFile(key: string) {
  try {
    await unlink(path.join(storageDir(), key));
  } catch {
    /* ignore */
  }
}

export function mimeForKey(key: string) {
  const ext = key.split(".").pop();
  return ext === "pdf" ? "application/pdf" : ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
}
