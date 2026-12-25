import { route } from "@/lib/api";
import { listCategories } from "@medical/core";
export const GET = route({}, async () => ({ categories: await listCategories() }));
