import { route } from "@/lib/api";
import { liveOrders } from "@medical/core";

/** The customer's running orders, read every few seconds by the live bar. */
export const GET = route({ auth: true }, async ({ user }) => ({ orders: await liveOrders(user!.id) }));
