import { route } from "@/lib/api";
import { autocomplete } from "@medical/core";

export const GET = route({}, async ({ req }) => ({ results: await autocomplete((new URL(req.url).searchParams.get("q") ?? "").slice(0, 60)) }));
