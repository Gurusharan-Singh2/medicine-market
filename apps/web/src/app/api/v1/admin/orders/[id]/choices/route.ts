import { intParam, route } from "@/lib/api";
import { assignmentChoices } from "@medical/core";

/** Pharmacies and riders an admin can give this order to. */
export const GET = route({ roles: ["admin", "support"], permission: "orders.manage" }, async ({ params }) => assignmentChoices(intParam(params.id)));
