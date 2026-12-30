/**
 * File storage. Everything is private except kind "media" (storefront pictures uploaded by admins), which
 * /api/v1/media serves to everyone. Files live outside the public web root and are only served through
 * authorised API routes. Uses S3-compatible object storage (Backblaze B2 / R2 / MinIO) when
 * S3_* env vars are set, falling back to local disk (STORAGE_DIR) in development.
 */
import { DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createHash, createHmac } from "node:crypto";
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

export const APK_APPS = {
  customer: {
    id: "customer",
    key: "apps/nearwell-customer.apk",
    filename: "nearwell-customer.apk",
    packageId: "in.nearwell.app",
    name: "Nearwell",
    role: "Customer App",
    description: "Order medicines, upload prescriptions, book lab tests, and track live deliveries.",
    color: "#1f9d5c",
    defaultVersionName: "1.9",
    defaultVersionCode: 10,
  },
  delivery: {
    id: "delivery",
    key: "apps/delivery-app.apk",
    filename: "delivery-app.apk",
    packageId: "in.nearwell.delivery",
    name: "Nearwell Delivery",
    role: "Delivery Partner App",
    description: "Accept delivery requests, navigate pickups & drops, and track rider earnings.",
    color: "#0f766e",
    defaultVersionName: "1.7",
    defaultVersionCode: 15,
  },
  vendor: {
    id: "vendor",
    key: "apps/vendor-app.apk",
    filename: "vendor-app.apk",
    packageId: "in.nearwell.vendor",
    name: "Nearwell Vendor",
    role: "Pharmacy Partner App",
    description: "Receive new pharmacy orders with sound alerts, manage packing, and track stock.",
    color: "#075450",
    defaultVersionName: "1.4",
    defaultVersionCode: 5,
  },
} as const;

export type ApkAppId = keyof typeof APK_APPS;

export interface ApkManifestEntry {
  versionName: string;
  versionCode: number;
  sizeBytes: number;
  sha256: string;
  updatedAt: string;
  key: string;
  filename: string;
  packageId: string;
  name: string;
}

const encRfc3986 = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const hmacSha256 = (key: string | Buffer, msg: string) => createHmac("sha256", key).update(msg).digest();

/** Generates a pure Node crypto AWS SigV4 presigned GET URL for Backblaze B2 / S3 (avoids Vercel 4.5 MB limit). */
export function presignS3GetUrl(key: string, downloadFilename?: string, expiresSeconds = 600): string | null {
  const bucket = process.env.S3_BUCKET;
  const endpointRaw = process.env.S3_ENDPOINT;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  if (!bucket || !endpointRaw || !accessKeyId || !secretAccessKey) return null;

  const endpoint = /^https?:\/\//i.test(endpointRaw) ? endpointRaw : `https://${endpointRaw}`;
  const u = new URL(endpoint);
  const region = process.env.S3_REGION || u.hostname.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/i)?.[1] || "us-east-1";

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const canonicalUri = `/${encRfc3986(bucket)}/${key.split("/").map(encRfc3986).join("/")}`;

  const queryParams: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(Math.min(604800, Math.max(60, expiresSeconds))),
    "X-Amz-SignedHeaders": "host",
  };
  if (downloadFilename) {
    queryParams["response-content-disposition"] = `attachment; filename="${downloadFilename.replace(/"/g, "")}"`;
    queryParams["response-content-type"] = "application/vnd.android.package-archive";
  }

  const canonicalQuery = Object.keys(queryParams)
    .sort()
    .map((k) => `${encRfc3986(k)}=${encRfc3986(queryParams[k]!)}`)
    .join("&");

  const canonicalRequest = ["GET", canonicalUri, canonicalQuery, `host:${u.host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    createHash("sha256").update(canonicalRequest).digest("hex"),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, "s3");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  return `${u.protocol}//${u.host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

/** Reads apps/manifest.json uploaded to Backblaze B2 alongside the APK files. */
export async function getAppsManifest(): Promise<Partial<Record<ApkAppId, ApkManifestEntry>>> {
  const s3 = s3Config();
  if (!s3) return {};
  try {
    const res = await s3.client.send(new GetObjectCommand({ Bucket: s3.bucket, Key: "apps/manifest.json" }));
    if (!res.Body) return {};
    const text = Buffer.from(await res.Body.transformToByteArray()).toString("utf8");
    return JSON.parse(text) as Partial<Record<ApkAppId, ApkManifestEntry>>;
  } catch {
    return {};
  }
}
