"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { useAdminSave } from "@/components/portal/use-admin-save";
import { Button, Field, Input, Textarea } from "@/components/ui";
import type { AppSettings } from "@medical/core";
import { useState } from "react";

const A = "/api/v1/admin/actions";

export function SettingEditor({ k, label, value }: { k: string; label: string; value: Record<string, unknown> }) {
  const toast = useToast();
  const [text, setText] = useState(JSON.stringify(value, null, 2));
  return (
    <div className="space-y-2">
      <h2 className="text-sm font-bold">{label}</h2>
      <Textarea className="min-h-40 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
      <Button size="sm" onClick={async () => {
        try { await api(A, { body: { action: "setting.update", key: k, value: JSON.parse(text) } }); toast("Saved"); } catch (e) { toast(e instanceof SyntaxError ? "Invalid JSON" : (e as Error).message, "err"); }
      }}>Save</Button>
    </div>
  );
}

const SOCIAL = [["facebook", "Facebook", "https://www.facebook.com/yourpage"], ["instagram", "Instagram", "https://www.instagram.com/yourpage"], ["snapchat", "Snapchat", "https://www.snapchat.com/add/yourname"], ["linkedin", "LinkedIn", "https://www.linkedin.com/company/yourpage"]] as const;

/** Links behind the social media icons in the footer. */
export function SocialEditor({ value }: { value: AppSettings["social"] }) {
  const { save, busy } = useAdminSave();
  const [links, setLinks] = useState(value);
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void save({ action: "social.save", ...links }); }}>
      <div>
        <h2 className="font-bold">Social media links</h2>
        <p className="text-xs text-ink-3">Shown as icons at the bottom of the shop. Leave a link empty to hide its icon.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {SOCIAL.map(([k, name, example]) => (
          <Field key={k} label={name}><Input type="url" value={links[k]} placeholder={example} onChange={(e) => setLinks({ ...links, [k]: e.target.value })} /></Field>
        ))}
      </div>
      <Button size="sm" loading={busy} disabled={JSON.stringify(links) === JSON.stringify(value)}>Save</Button>
    </form>
  );
}

const ICON_PRESETS = [
  { id: "default", label: "Default", bg: "#1f9d5c", fg: "#ffffff" },
  { id: "festive", label: "Festive", bg: "#d97706", fg: "#ffffff" },
  { id: "dark", label: "Dark", bg: "#0f172a", fg: "#34d399" },
  { id: "care", label: "Care Teal", bg: "#0f766e", fg: "#ffffff" },
] as const;

/** Mobile app animated splash screen & pre-bundled Android launcher icon preset. */
export function AppBrandingEditor({ value }: { value: AppSettings["app"] }) {
  const toast = useToast();
  const [form, setForm] = useState(value);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  async function uploadLottie(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/v1/admin/app-config/lottie", { method: "POST", body: fd });
      const data = (await res.json()) as { url?: string; error?: string; w?: number; h?: number; size?: number };
      if (!res.ok || !data.url) throw new Error(data.error || "Upload failed");
      setForm((cur) => ({ ...cur, splashLottieUrl: data.url! }));
      toast(`Uploaded ${data.w}×${data.h} Lottie (${Math.round((data.size ?? 0) / 1024)} KB) — click Save app branding`);
    } catch (err) {
      toast((err as Error).message, "err");
    } finally {
      setUploading(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/v1/admin/app-config", { method: "PUT", body: form });
      toast("Mobile app branding saved");
    } catch (err) {
      toast((err as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={(e) => void save(e)}>
      <div>
        <h2 className="font-bold">Mobile app (Splash screen &amp; icon)</h2>
        <p className="text-xs text-ink-3">Controls the animated splash screen and pre-bundled Android launcher icon fetched by the app from <code>/api/v1/app-config</code>.</p>
      </div>
      <div className="space-y-2">
        <div className="text-xs font-semibold text-ink-2">Launcher icon preset</div>
        <div className="flex flex-wrap gap-2">
          {ICON_PRESETS.map((p) => {
            const active = form.iconPreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setForm({ ...form, iconPreset: p.id })}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${active ? "border-brand-600 bg-brand-50 text-brand-700" : "border-line bg-white text-ink-2 hover:bg-bg-2"}`}
              >
                <span className="grid size-7 place-items-center rounded-lg text-base font-bold" style={{ backgroundColor: p.bg, color: p.fg }}>+</span>
                {p.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Splash background color">
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={form.splashBg}
              onChange={(e) => setForm({ ...form, splashBg: e.target.value })}
              className="h-10 w-12 cursor-pointer rounded-lg border border-line bg-white p-1"
            />
            <Input
              value={form.splashBg}
              placeholder="#1f9d5c"
              onChange={(e) => setForm({ ...form, splashBg: e.target.value })}
            />
          </div>
        </Field>
        <Field label="Splash tagline">
          <Input
            value={form.splashTagline}
            maxLength={120}
            placeholder="Medicines, lab tests & doctors near you"
            onChange={(e) => setForm({ ...form, splashTagline: e.target.value })}
          />
        </Field>
      </div>
      <Field label="Splash logo URL (optional — leave empty for built-in emblem)">
        <Input
          value={form.splashLogoUrl}
          placeholder="https://... or /api/v1/media/..."
          onChange={(e) => setForm({ ...form, splashLogoUrl: e.target.value })}
        />
      </Field>
      <Field label="Splash Lottie JSON URL (optional — upload a .json or paste a URL)">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="min-w-0 flex-1"
            value={form.splashLottieUrl ?? ""}
            placeholder="https://assets.example.com/splash.json"
            onChange={(e) => setForm({ ...form, splashLottieUrl: e.target.value })}
          />
          <label className="inline-flex h-10 shrink-0 cursor-pointer items-center rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink-2 transition hover:bg-bg-2">
            {uploading ? "Uploading…" : "Upload .json"}
            <input type="file" accept=".json,application/json" className="sr-only" disabled={uploading} onChange={(e) => void uploadLottie(e)} />
          </label>
          {form.splashLottieUrl && (
            <button
              type="button"
              onClick={() => setForm({ ...form, splashLottieUrl: "" })}
              className="h-10 shrink-0 rounded-xl px-2 text-xs font-semibold text-danger hover:bg-danger-bg"
            >
              Clear
            </button>
          )}
        </div>
      </Field>
      <p className="text-[11px] text-ink-3">
        Note: Android home-screen launcher icons must be static images compiled inside the APK (use the presets above). Lottie works dynamically for the animated splash screen without rebuilding the app.
      </p>
      <div className="flex items-center gap-3">
        <Button size="sm" loading={busy}>Save app branding</Button>
        <div className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-white" style={{ backgroundColor: /^#[0-9a-fA-F]{6}$/.test(form.splashBg) ? form.splashBg : "#1f9d5c" }}>
          <span className="font-bold">Preview:</span>
          <span className="truncate max-w-52">{form.splashTagline || "Medicines near you"}</span>
        </div>
      </div>
    </form>
  );
}
