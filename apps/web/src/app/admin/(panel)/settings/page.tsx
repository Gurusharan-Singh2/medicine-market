import { Card } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { getSetting, otpProviderStatus, paymentConfigStatus, APP_ICON_PRESETS, type AppSettings, type OWN_EDITOR_KEYS } from "@medical/core";
import { AppBrandingEditor, ContactEditor, OtpSettingsEditor, PaymentSettingsEditor, SettingEditor, SocialEditor } from "./editors";

type EditableKey = Exclude<keyof AppSettings, (typeof OWN_EDITOR_KEYS)[number]>;

const LABELS: Record<EditableKey, string> = {
  service: "Serviceability (global max radius km, timezone)",
  assignment: "Order assignment (vendor accept / partner offer seconds, attempts, ranking weights)",
  checkout: "Customer charges (delivery fee, platform fee, small cart charge: fee ₹ when items total is below ₹)",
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
