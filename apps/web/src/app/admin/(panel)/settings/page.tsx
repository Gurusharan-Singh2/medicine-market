import { Card } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { getSetting, otpProviderStatus, paymentConfigStatus, APP_ICON_PRESETS, type AppSettings, type OWN_EDITOR_KEYS } from "@medical/core";
import Link from "next/link";
import { AppBrandingEditor, ContactEditor, OtpSettingsEditor, PaymentSettingsEditor, SettingEditor, SocialEditor } from "./editors";

type EditableKey = Exclude<keyof AppSettings, (typeof OWN_EDITOR_KEYS)[number]>;

const LABELS: Record<EditableKey, string> = {
  donation: "Cart donation (on/off, cause title & description, amount ₹, max ₹)",
  commission: "Commissions & service fees",
  cod: "Cash on delivery",
  weather: "Weather incentive switch",
  brand: "Brand & grievance contact",
  retention: "Data retention (days)",
};

export default async function Settings() {
  await requireUser({ roles: ["admin"], permission: "settings.manage" });
  const keys = Object.keys(LABELS) as EditableKey[]; // themes and home page have their own editor
  const values = await Promise.all(keys.map((k) => getSetting(k)));
  const [brand, social, app, otp, payments, payStatus] = await Promise.all([
    getSetting("brand"),
    getSetting("social"),
    getSetting("app"),
    getSetting("otp"),
    getSetting("payments"),
    paymentConfigStatus(),
  ]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Settings</h1>
      <p className="text-sm text-ink-3">Delivery charges, distances and how orders are assigned are now under <Link href="/admin/delivery-rules" className="font-semibold text-brand-600">Delivery rules</Link>.</p>
      <Card className="p-4"><PaymentSettingsEditor value={payments} status={payStatus} /></Card>
      <Card className="p-4"><OtpSettingsEditor value={otp} status={otpProviderStatus()} /></Card>
      <Card className="p-4"><AppBrandingEditor value={app} presets={APP_ICON_PRESETS} /></Card>
      <Card className="p-4"><ContactEditor value={brand} /></Card>
      <Card className="p-4"><SocialEditor value={social} /></Card>
      <div className="grid gap-4 lg:grid-cols-2">
        {keys.map((k, i) => <Card key={k} className="p-4"><SettingEditor k={k} label={LABELS[k]} value={values[i] as unknown as Record<string, unknown>} /></Card>)}
      </div>
    </div>
  );
}
