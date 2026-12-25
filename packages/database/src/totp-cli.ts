import { totp } from "@medical/core";
const secret = process.env.ADMIN_TOTP_SECRET ?? "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
console.log(`Current admin 2FA code: ${totp(secret)} (valid ~30s). Add the secret to an authenticator app for real use.`);
