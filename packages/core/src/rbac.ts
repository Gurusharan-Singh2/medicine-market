import type { Role } from "@medical/database";

/** Permission catalogue. Authorisation is always enforced server-side via can()/requirePermission(). */
export const PERMISSIONS = {
  "catalog.manage": "Create and edit medicines, categories and brands",
  "vendors.verify": "Approve, reject or suspend vendors",
  "partners.verify": "Approve, reject or suspend delivery partners",
  "labs.verify": "Approve laboratories",
  "doctors.verify": "Verify doctor credentials and publish profiles",
  "orders.view_all": "View all orders",
  "orders.manage": "Cancel, reassign and refund orders",
  "prescriptions.review": "Review prescriptions (authorised pharmacists only)",
  "payouts.configure": "Configure delivery payout rules",
  "finance.view": "View ledger, settlements and reports",
  "finance.settle": "Run settlements and payouts",
  "settings.manage": "Change system settings, zones and serviceability",
  "cms.write": "Write wellness articles",
  "cms.publish": "Approve and publish wellness articles",
  "coupons.manage": "Manage coupons and banners",
  "support.handle": "Handle support tickets",
  "users.manage": "Manage users and roles",
  "audit.view": "View audit logs",
  "vendor.portal": "Use the vendor portal",
  "delivery.portal": "Use the delivery partner portal",
  "lab.portal": "Use the laboratory portal",
  "doctor.portal": "Use the doctor portal",
} as const;

export type Permission = keyof typeof PERMISSIONS;

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  customer: [],
  vendor: ["vendor.portal", "prescriptions.review"],
  delivery: ["delivery.portal"],
  lab: ["lab.portal"],
  doctor: ["doctor.portal"],
  support: ["orders.view_all", "support.handle", "prescriptions.review", "cms.write"],
  admin: Object.keys(PERMISSIONS).filter((p) => !p.endsWith(".portal")) as Permission[],
};

export function can(role: Role | undefined | null, permission: Permission): boolean {
  return !!role && ROLE_PERMISSIONS[role].includes(permission);
}

export const PORTAL_HOME: Record<Role, string> = {
  customer: "/account",
  vendor: "/vendor",
  delivery: "/delivery-partner",
  lab: "/lab-partner",
  doctor: "/doctor",
  admin: "/admin",
  support: "/admin",
};
