import { route } from "@/lib/api";
import { getLocation } from "@/lib/location";
import { labsForTest, listLabTests, notFound } from "@medical/core";

export const GET = route({}, async ({ params }) => {
  const t = (await listLabTests()).find((x) => x.slug === params.slug);
  if (!t) throw notFound();
  return { test: t, labs: await labsForTest(t.id, await getLocation()) };
});
