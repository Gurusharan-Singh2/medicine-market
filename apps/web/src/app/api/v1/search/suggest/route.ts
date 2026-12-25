import { route } from "@/lib/api";
import { searchSuggestions } from "@medical/core";

export const GET = route({}, async ({ req }) => ({ suggestions: await searchSuggestions((new URL(req.url).searchParams.get("q") ?? "").slice(0, 60)) }));
