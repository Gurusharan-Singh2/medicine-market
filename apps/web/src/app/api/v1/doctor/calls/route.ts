import { route } from "@/lib/api";
import { consultNoAnswer, declineConsult, doctorCalls, issueConsult, setDoctorOnline, takeConsult } from "@medical/core";
import { doctorCallSchema } from "@medical/validation";

/** Customers who wait for a call. A phone number is sent only to the doctor who has taken that call. */
export const GET = route({ roles: ["doctor"] }, async ({ user }) => doctorCalls(user!.id));

export const POST = route({ roles: ["doctor"], body: doctorCallSchema }, async ({ user, body }) => {
  switch (body.action) {
    case "online": return setDoctorOnline(user!.id, body.online);
    case "take": return takeConsult(user!.id, body.id);
    case "no_answer": return consultNoAnswer(user!.id, body.id);
    case "decline": return declineConsult(user!.id, body.id, body.reason);
    case "issue": return issueConsult(user!.id, body.id, body);
  }
});
