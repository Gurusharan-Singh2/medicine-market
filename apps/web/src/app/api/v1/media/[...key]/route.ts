import { loadFile, mimeForKey } from "@medical/core";

/** Public storefront pictures uploaded in Admin. Only the "media" area is reachable here; every other stored file stays private. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/");
  if (!key.startsWith("media/") || key.endsWith(".pdf")) return new Response("Not found", { status: 404 });
  try {
    const file = await loadFile(key);
    return new Response(new Uint8Array(file), { headers: { "Content-Type": mimeForKey(key), "Cache-Control": "public, max-age=31536000, immutable" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
