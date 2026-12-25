import { route } from "@/lib/api";
import { getImages } from "@/lib/storefront";
import { imageFor, shopCategories } from "@medical/core";
export const GET = route({}, async () => {
  const [categories, images] = await Promise.all([shopCategories(), getImages()]);
  return { categories: categories.map((c) => ({ ...c, image: imageFor(images, `category:${c.slug}`) })) };
});
