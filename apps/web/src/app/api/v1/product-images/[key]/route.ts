import { loadProductImage } from "@medical/core";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ key: string }> }) {
  const { key } = await ctx.params;
  if (!/^[a-z0-9-]+\.webp$/i.test(key)) {
    return new Response("Not found", { status: 404 });
  }
  try {
    const buf = await loadProductImage(key);
    return new Response(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
