/** OTP delivery providers: Fast2SMS (DLT), MSG91, official WhatsApp Cloud API, and SMTP email. */
import nodemailer from "nodemailer";

export type OtpProvider = "fast2sms" | "msg91" | "whatsapp" | "openwa";

export const fast2smsReady = () => !!(process.env.FAST2SMS_API_KEY && process.env.FAST2SMS_SENDER_ID && (process.env.FAST2SMS_MESSAGE_ID || process.env.FAST2SMS_DLT_TEMPLATE_ID));
export const msg91Ready = () => !!(process.env.MSG91_AUTH_KEY && process.env.MSG91_TEMPLATE_ID);
export const whatsappOtpReady = () => !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID && process.env.WHATSAPP_OTP_TEMPLATE);
export const openwaReady = () => !!(process.env.OPENWA_URL && process.env.OPENWA_API_KEY && process.env.OPENWA_SESSION);
export const smtpReady = () => !!process.env.SMTP_HOST;
export const googleAuthReady = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export const otpProviderStatus = () => ({
  fast2sms: fast2smsReady(),
  msg91: msg91Ready(),
  whatsapp: whatsappOtpReady(),
  openwa: openwaReady(),
  email: smtpReady(),
  google: googleAuthReady(),
});

const openwaCache: { id?: string; at?: number } = {};

async function resolveOpenWaSessionId(base: string, apiKey: string, wanted: string, force = false): Promise<string> {
  if (!force && openwaCache.id && openwaCache.at && Date.now() - openwaCache.at < 60_000) return openwaCache.id;
  const res = await fetch(`${base}/api/sessions`, { headers: { "X-API-Key": apiKey } });
  if (!res.ok) throw new Error(`OpenWA sessions ${res.status}`);
  const list = (await res.json()) as { id: string; name?: string; status?: string }[];
  const found =
    list.find((s) => s.id === wanted || s.name === wanted) ??
    list.find((s) => s.status === "ready");
  if (!found) throw new Error(`OpenWA session "${wanted}" not found or not connected`);
  openwaCache.id = found.id;
  openwaCache.at = Date.now();
  return found.id;
}

export async function sendOpenWaText(phone: string, text: string): Promise<void> {
  if (!openwaReady()) throw new Error("OpenWA is not configured (set OPENWA_URL, OPENWA_API_KEY, OPENWA_SESSION in Vercel)");
  const base = process.env.OPENWA_URL!.replace(/\/+$/, "");
  const apiKey = process.env.OPENWA_API_KEY!;
  const wanted = process.env.OPENWA_SESSION!;
  const payload = JSON.stringify({ chatId: `91${phone}@c.us`, text });

  let sessionId = await resolveOpenWaSessionId(base, apiKey, wanted);
  let res = await fetch(`${base}/api/sessions/${encodeURIComponent(sessionId)}/messages/send-text`, {
    method: "POST",
    headers: { "X-API-Key": apiKey, "Content-Type": "application/json" },
    body: payload,
  });
  if (res.status === 404) {
    sessionId = await resolveOpenWaSessionId(base, apiKey, wanted, true);
    res = await fetch(`${base}/api/sessions/${encodeURIComponent(sessionId)}/messages/send-text`, {
      method: "POST",
      headers: { "X-API-Key": apiKey, "Content-Type": "application/json" },
      body: payload,
    });
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`OpenWA ${res.status}${body ? `: ${body.slice(0, 140)}` : ""}`);
  }
}

export async function sendFast2SmsDlt(phone: string, variablesValues: string): Promise<void> {
  const messageId = process.env.FAST2SMS_MESSAGE_ID || process.env.FAST2SMS_DLT_TEMPLATE_ID;
  const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
    method: "POST",
    headers: {
      authorization: process.env.FAST2SMS_API_KEY!,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      route: "dlt",
      sender_id: process.env.FAST2SMS_SENDER_ID!,
      message: messageId!,
      variables_values: variablesValues,
      numbers: phone,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as { return?: boolean; message?: string | string[] };
  if (!res.ok || data.return === false) {
    const msg = Array.isArray(data.message) ? data.message.join(", ") : data.message;
    throw new Error(`Fast2SMS ${res.status}${msg ? `: ${msg}` : ""}`);
  }
}

export async function sendOtpSmsOrWhatsapp(phone: string, code: string, provider: OtpProvider): Promise<void> {
  const brand = process.env.NEXT_PUBLIC_BRAND_NAME ?? "Nearwell";
  if (provider === "openwa") {
    const body = `*${code}* is your ${brand} verification code\n\nValid for 5 minutes. Do not share this code with anyone.`;
    await sendOpenWaText(phone, body);
    return;
  }
  if (provider === "fast2sms") {
    if (!fast2smsReady()) throw new Error("Fast2SMS DLT is not configured (set FAST2SMS_API_KEY, FAST2SMS_SENDER_ID, FAST2SMS_MESSAGE_ID in Vercel)");
    await sendFast2SmsDlt(phone, code);
    return;
  }
  if (provider === "whatsapp") {
    if (!whatsappOtpReady()) throw new Error("WhatsApp OTP is not configured (set WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, WHATSAPP_OTP_TEMPLATE in Vercel)");
    const res = await fetch(`https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION || "v23.0"}/${process.env.WHATSAPP_PHONE_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: `91${phone}`,
        type: "template",
        template: {
          name: process.env.WHATSAPP_OTP_TEMPLATE!,
          language: { code: process.env.WHATSAPP_LANG || "en" },
          components: [
            { type: "body", parameters: [{ type: "text", text: code }] },
            { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
          ],
        },
      }),
    });
    if (!res.ok) throw new Error(`WhatsApp OTP ${res.status}`);
    return;
  }
  if (!msg91Ready()) throw new Error("MSG91 is not configured (set MSG91_AUTH_KEY, MSG91_TEMPLATE_ID in Vercel)");
  const body = `Your ${brand} login code is ${code}. It expires in 5 minutes. Do not share it.`;
  const res = await fetch("https://control.msg91.com/api/v5/flow/", {
    method: "POST",
    headers: { authkey: process.env.MSG91_AUTH_KEY!, "Content-Type": "application/json" },
    body: JSON.stringify({ template_id: process.env.MSG91_TEMPLATE_ID!, short_url: "0", recipients: [{ mobiles: `91${phone}`, message: body }] }),
  });
  if (!res.ok) throw new Error(`MSG91 ${res.status}`);
}

export async function sendOtpEmail(email: string, code: string): Promise<void> {
  if (!smtpReady()) throw new Error("Email SMTP is not configured (set SMTP_HOST in Vercel)");
  const port = Number(process.env.SMTP_PORT || 587);
  const mailer = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    connectionTimeout: 10_000,
  });
  const brand = process.env.NEXT_PUBLIC_BRAND_NAME ?? "Nearwell";
  await mailer.sendMail({
    from: process.env.SMTP_FROM || `"${brand}" <${process.env.SMTP_USER}>`,
    to: email,
    subject: `Your ${brand} login code`,
    text: `Your ${brand} login code is ${code}. It expires in 5 minutes. Do not share it.`,
  });
}
