"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { useAdminSave } from "@/components/portal/use-admin-save";
import { Button, Field, Input, Textarea } from "@/components/ui";
import type { AppIconPreset, AppSettings } from "@medical/core";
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

const ICON_GROUPS = [
  { key: "core", title: "Core" },
  { key: "festival", title: "Festivals (14)" },
  { key: "season", title: "Seasons (6)" },
] as const;

interface IconPresetOption {
  readonly id: AppIconPreset;
  readonly label: string;
  readonly group: "core" | "festival" | "season";
  readonly bg: string;
  readonly fg: string;
  readonly thumb: string;
}

/** Mobile app animated splash screen & pre-bundled Android launcher icon preset. */
export function AppBrandingEditor({ value, presets }: { value: AppSettings["app"]; presets: readonly IconPresetOption[] }) {
  const toast = useToast();
  const [form, setForm] = useState(value);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<"" | "icon" | "splash" | "lottie">("");

  async function uploadImage(e: React.ChangeEvent<HTMLInputElement>, kind: "icon" | "splash") {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(kind);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("kind", kind);
      const res = await fetch("/api/v1/admin/app-config/icon", { method: "POST", body: fd });
      const data = (await res.json()) as { url?: string; url192?: string; error?: string; w?: number; h?: number; size?: number };
      if (!res.ok || !data.url) throw new Error(data.error || "Upload failed");
      if (kind === "icon") {
        setForm((cur) => ({ ...cur, appIconUrl: data.url!, appIcon192Url: data.url192 ?? data.url! }));
        toast(`Uploaded app icon (${data.w}×${data.h} + 192×192 PNG) — click Save app branding`);
      } else {
        setForm((cur) => ({ ...cur, splashLogoUrl: data.url! }));
        toast(`Uploaded splash logo (${data.w}×${data.h} PNG, ${Math.round((data.size ?? 0) / 1024)} KB) — click Save app branding`);
      }
    } catch (err) {
      toast((err as Error).message, "err");
    } finally {
      setUploading("");
    }
  }

  async function uploadLottie(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading("lottie");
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
      setUploading("");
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
        <p className="text-xs text-ink-3">Controls the PWA icon, animated splash screen, and pre-bundled Android launcher icon fetched from <code>/api/v1/app-config</code>.</p>
      </div>

      {/* Recommended sizes reference */}
      <div className="grid gap-2 rounded-xl border border-line bg-bg-2 p-3 text-xs sm:grid-cols-3">
        <div>
          <div className="font-bold text-ink">App / PWA icon</div>
          <div className="text-ink-3"><b>512 × 512 px</b> (or 1024 × 1024) square PNG. Auto-resized to 512×512 &amp; 192×192.</div>
        </div>
        <div>
          <div className="font-bold text-ink">Splash logo</div>
          <div className="text-ink-3"><b>512 × 512 px</b> square PNG (transparent background recommended).</div>
        </div>
        <div>
          <div className="font-bold text-ink">Lottie splash</div>
          <div className="text-ink-3"><b>1080 × 1920 px</b> (9:16 portrait) <code>.json</code> file, max <b>1.5 MB</b>.</div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="text-xs font-semibold text-ink-2">Android APK launcher icon preset (24 icons — switches live without rebuild)</div>
        {ICON_GROUPS.map((grp) => (
          <div key={grp.key} className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-3">{grp.title}</div>
            <div className="flex flex-wrap gap-2">
              {presets.filter((p) => p.group === grp.key).map((p) => {
                const active = form.iconPreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setForm({ ...form, iconPreset: p.id })}
                    className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${active ? "border-brand-600 bg-brand-50 text-brand-700 ring-1 ring-brand-600" : "border-line bg-white text-ink-2 hover:bg-bg-2"}`}
                  >
                    {p.thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element -- static preset icon thumbnail
                      <img src={p.thumb} alt={p.label} className="size-8 rounded-lg object-cover" />
                    ) : (
                      <span className="grid size-8 place-items-center rounded-lg text-base font-bold" style={{ backgroundColor: p.bg, color: p.fg }}>+</span>
                    )}
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <Field label="Custom App / PWA icon (512 × 512 px PNG — updates PWA &amp; browser install icon immediately)">
        <div className="flex flex-wrap items-center gap-2">
          {form.appIconUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- admin preview of uploaded icon
            <img src={form.appIconUrl} alt="App icon preview" className="size-10 shrink-0 rounded-xl border border-line bg-white object-cover" />
          ) : (
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-dashed border-line bg-bg-2 text-[10px] font-semibold text-ink-3">512</span>
          )}
          <Input
            className="min-w-0 flex-1"
            value={form.appIconUrl ?? ""}
            placeholder="https://... or upload a 512×512 PNG"
            onChange={(e) => setForm({ ...form, appIconUrl: e.target.value, appIcon192Url: e.target.value })}
          />
          <label className="inline-flex h-10 shrink-0 cursor-pointer items-center rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink-2 transition hover:bg-bg-2">
            {uploading === "icon" ? "Uploading…" : "Upload icon"}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={!!uploading} onChange={(e) => void uploadImage(e, "icon")} />
          </label>
          {form.appIconUrl && (
            <button
              type="button"
              onClick={() => setForm({ ...form, appIconUrl: "", appIcon192Url: "" })}
              className="h-10 shrink-0 rounded-xl px-2 text-xs font-semibold text-danger hover:bg-danger-bg"
            >
              Clear
            </button>
          )}
        </div>
      </Field>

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

      <Field label="Splash logo (512 × 512 px transparent PNG — leave empty for built-in emblem)">
        <div className="flex flex-wrap items-center gap-2">
          {form.splashLogoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- admin preview of uploaded splash logo
            <img src={form.splashLogoUrl} alt="Splash logo preview" className="size-10 shrink-0 rounded-xl border border-line bg-white object-contain p-1" />
          ) : (
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-dashed border-line bg-bg-2 text-[10px] font-semibold text-ink-3">512</span>
          )}
          <Input
            className="min-w-0 flex-1"
            value={form.splashLogoUrl}
            placeholder="https://... or /api/v1/media/..."
            onChange={(e) => setForm({ ...form, splashLogoUrl: e.target.value })}
          />
          <label className="inline-flex h-10 shrink-0 cursor-pointer items-center rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink-2 transition hover:bg-bg-2">
            {uploading === "splash" ? "Uploading…" : "Upload logo"}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={!!uploading} onChange={(e) => void uploadImage(e, "splash")} />
          </label>
          {form.splashLogoUrl && (
            <button
              type="button"
              onClick={() => setForm({ ...form, splashLogoUrl: "" })}
              className="h-10 shrink-0 rounded-xl px-2 text-xs font-semibold text-danger hover:bg-danger-bg"
            >
              Clear
            </button>
          )}
        </div>
      </Field>

      <Field label="Splash Lottie JSON URL (1080 × 1920 px .json, max 1.5 MB — overrides static logo)">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="min-w-0 flex-1"
            value={form.splashLottieUrl ?? ""}
            placeholder="https://assets.example.com/splash.json"
            onChange={(e) => setForm({ ...form, splashLottieUrl: e.target.value })}
          />
          <label className="inline-flex h-10 shrink-0 cursor-pointer items-center rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink-2 transition hover:bg-bg-2">
            {uploading === "lottie" ? "Uploading…" : "Upload .json"}
            <input type="file" accept=".json,application/json" className="sr-only" disabled={!!uploading} onChange={(e) => void uploadLottie(e)} />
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
        Note: Uploaded <b>App / PWA icon</b> updates the installable web/PWA icon immediately. Android APK home-screen icons must be compiled inside the APK — use the 4 presets above for live switching, or rebuild the APK to bake in a new custom icon.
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
