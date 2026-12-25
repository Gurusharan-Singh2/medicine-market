import { route } from "@/lib/api";
import { getProductBySlug, notFound } from "@medical/core";

export const GET = route({}, async ({ params }) => {
  const p = await getProductBySlug(params.slug ?? "");
  if (!p) throw notFound();
  return p;
});
