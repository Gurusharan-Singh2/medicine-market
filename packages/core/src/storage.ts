/**
 * File storage. Everything is private except kind "media" (storefront pictures uploaded by admins), which
 * /api/v1/media serves to everyone. Files live outside the public web root and are only served through
 * authorised API routes. Uses S3-compatible object storage (Backblaze B2 / R2 / MinIO) when
 * S3_* env vars are set, falling back to local disk (STORAGE_DIR) in development.
 */
import { DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomToken } from "./crypto";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED: Record<string, { ext: string; magic: (b: Buffer) => boolean }> = {
  "image/jpeg": { ext: "jpg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { ext: "png", magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  "image/webp": { ext: "webp", magic: (b) => b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP" },
  "application/pdf": { ext: "pdf", magic: (b) => b.subarray(0, 5).toString() === "%PDF-" },
};

const g = globalThis as unknown as { __medicalS3?: S3Client | null };

function s3Config(): { client: S3Client; bucket: string } | null {
  const bucket = process.env.S3_BUCKET;
  const endpointRaw = process.env.S3_ENDPOINT;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  if (!bucket || !endpointRaw || !accessKeyId || !secretAccessKey) return null;

  if (!g.__medicalS3) {
    const endpoint = /^https?:\/\//i.test(endpointRaw) ? endpointRaw : `https://${endpointRaw}`;
    const region = process.env.S3_REGION || endpoint.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/i)?.[1] || "us-east-1";
    g.__medicalS3 = new S3Client({
      endpoint,
      region,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
    });
  }
  return { client: g.__medicalS3, bucket };
}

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

export async function saveFile(kind: "prescriptions" | "lab-reports" | "kyc" | "delivery-proof" | "media", buf: Buffer, ext: string): Promise<string> {
  const now = new Date();
  const key = `${kind}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomToken(18)}.${ext}`;
  const s3 = s3Config();
  if (s3) {
    await s3.client.send(
      new PutObjectCommand({
        Bucket: s3.bucket,
        Key: key,
        Body: buf,
        ContentType: mimeForKey(key),
      }),
    );
    return key;
  }
  const full = path.join(storageDir(), key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, buf, { mode: 0o600 });
  return key;
}

export async function loadFile(key: string): Promise<Buffer> {
  const isMediaJson = /^media\/\d{4}\/\d{2}\/[A-Za-z0-9_-]+\.json$/.test(key);
  if (!isMediaJson && !/^[a-z-]+\/\d{4}\/\d{2}\/[A-Za-z0-9_-]+\.(jpg|png|webp|pdf)$/.test(key)) throw new Error("Invalid storage key");
  const s3 = s3Config();
  if (s3) {
    const res = await s3.client.send(new GetObjectCommand({ Bucket: s3.bucket, Key: key }));
    if (!res.Body) throw new Error("Empty S3 object body");
    return Buffer.from(await res.Body.transformToByteArray());
  }
  return readFile(path.join(storageDir(), key));
}

export async function deleteFile(key: string) {
  const s3 = s3Config();
  if (s3) {
    try {
      await s3.client.send(new DeleteObjectCommand({ Bucket: s3.bucket, Key: key }));
    } catch {
      /* ignore */
    }
    return;
  }
  try {
    await unlink(path.join(storageDir(), key));
  } catch {
    /* ignore */
  }
}

/** Saves a validated public Lottie JSON animation in the media area (B2/S3 or local disk). */
export async function saveLottie(buf: Buffer): Promise<string> {
  const now = new Date();
  const key = `media/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomToken(18)}.json`;
  const s3 = s3Config();
  if (s3) {
    await s3.client.send(
      new PutObjectCommand({
        Bucket: s3.bucket,
        Key: key,
        Body: buf,
        ContentType: "application/json",
      }),
    );
    return key;
  }
  const full = path.join(storageDir(), key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, buf, { mode: 0o600 });
  return key;
}

export function mimeForKey(key: string) {
  const ext = key.split(".").pop();
  return ext === "pdf" ? "application/pdf" : ext === "json" ? "application/json" : ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
}

/** Lightweight connectivity check for S3/Backblaze B2 storage (no file transfer). */
export async function pingStorage(): Promise<{ configured: boolean; ok: boolean; bucket?: string }> {
  const s3 = s3Config();
  if (!s3) return { configured: false, ok: false };
  await s3.client.send(new HeadBucketCommand({ Bucket: s3.bucket }));
  return { configured: true, ok: true, bucket: s3.bucket };
}

/** Upload a converted product WebP image to S3 (S3_PRODUCTS_BUCKET or S3_BUCKET), returning its storefront URL. */
export async function saveProductImage(slug: string, buf: Buffer): Promise<string> {
  const safeSlug = slug.replace(/[^a-z0-9-]/gi, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 140) || "product";
  const filename = `${safeSlug}.webp`;
  const key = `products/${filename}`;
  const bucket = process.env.S3_PRODUCTS_BUCKET || process.env.S3_BUCKET;
  const s3 = s3Config();
  if (s3 && bucket) {
    await s3.client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buf,
        ContentType: "image/webp",
      }),
    );
    const publicBase = process.env.S3_PUBLIC_BASE_URL?.replace(/\/+$/, "");
    return publicBase ? `${publicBase}/${key}` : `/api/v1/product-images/${filename}`;
  }
  const full = path.join(storageDir(), key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, buf, { mode: 0o600 });
  return `/api/v1/product-images/${filename}`;
}

/** Read a product WebP image from S3 (products/* only) or local disk. */
export async function loadProductImage(filename: string): Promise<Buffer> {
  if (!/^[a-z0-9-]+\.webp$/i.test(filename)) throw new Error("Invalid product image filename");
  const key = `products/${filename}`;
  const bucket = process.env.S3_PRODUCTS_BUCKET || process.env.S3_BUCKET;
  const s3 = s3Config();
  if (s3 && bucket) {
    const res = await s3.client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!res.Body) throw new Error("Empty S3 object body");
    return Buffer.from(await res.Body.transformToByteArray());
  }
  return readFile(path.join(storageDir(), key));
}
