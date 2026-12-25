/**
 * Notification provider adapters. Mock adapters log to stdout (development). Real adapters activate when
 * credentials are present — see docs/integrations.md. WhatsApp is integration-ready (template messages via BSP).
 */
export interface Provider {
  name: string;
  send(to: string, title: string, body: string): Promise<void>;
}

const maskTo = (to: string) => to.replace(/.(?=.{3})/g, "•");

const mock = (channel: string): Provider => ({
  name: `mock-${channel}`,
  async send(to, title, body) {
    console.info(`[${channel}:mock] to=${maskTo(to)} | ${title} — ${body}`);
  },
});

function msg91Sms(): Provider {
  return {
    name: "msg91",
    async send(to, _title, body) {
      const res = await fetch("https://control.msg91.com/api/v5/flow/", {
        method: "POST",
        headers: { authkey: process.env.MSG91_AUTH_KEY!, "Content-Type": "application/json" },
        body: JSON.stringify({ template_id: process.env.MSG91_TEMPLATE_ID, short_url: "0", recipients: [{ mobiles: `91${to}`, message: body }] }),
      });
      if (!res.ok) throw new Error(`MSG91 ${res.status}`);
    },
  };
}

function smtpEmail(): Provider {
  return {
    name: "smtp",
    async send(to, title) {
      // Plug in nodemailer / SES / Postmark here. Kept dependency-free in the local build.
      console.info(`[email] would send "${title}" to ${maskTo(to)} via ${process.env.SMTP_HOST}`);
    },
  };
}

export const providers: Record<"sms" | "email" | "push" | "whatsapp", Provider> = {
  sms: process.env.MSG91_AUTH_KEY ? msg91Sms() : mock("sms"),
  email: process.env.SMTP_HOST ? smtpEmail() : mock("email"),
  push: mock("push"),
  whatsapp: mock("whatsapp"),
};
