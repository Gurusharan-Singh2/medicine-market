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
