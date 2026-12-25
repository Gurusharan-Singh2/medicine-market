import { route } from "@/lib/api";
import { bookAppointment, normalisePhone } from "@medical/core";
import { appointmentSchema } from "@medical/validation";
export const POST = route({ auth: true, body: appointmentSchema }, async ({ user, body }) => bookAppointment({ ...body, patientPhone: normalisePhone(body.patientPhone), userId: user!.id }));
