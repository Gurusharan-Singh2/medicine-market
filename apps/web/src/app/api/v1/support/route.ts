import { route } from "@/lib/api";
import { ticketSchema } from "@medical/validation";
import { db, supportTickets } from "@medical/database";

export const POST = route({ auth: true, body: ticketSchema }, async ({ user, body }) => {
  const [r] = await db.insert(supportTickets).values({ userId: user!.id, orderId: body.orderId ?? null, category: body.category, subject: body.subject, message: body.message });
  return { id: r.insertId };
});
