"use client";
import { ImageField } from "@/components/portal/image-field";
import { useAdminSave } from "@/components/portal/use-admin-save";

export interface PictureRow {
  group: string;
  key: string;
  label: string;
  own: string;
  fallback: string | null;
}

/** Pictures for things that have no picture of their own in the catalogue. Each upload is saved straight away. */
export function PictureManager({ rows }: { rows: PictureRow[] }) {
  const { save } = useAdminSave();
  return (
    <div className="space-y-3">
      <div>
        <h2 className="font-bold">Other pictures</h2>
        <p className="text-xs text-ink-3">Each upload is saved straight away. A doctor&apos;s own photo and an article&apos;s own cover are used first.</p>
      </div>
      {[...new Set(rows.map((r) => r.group))].map((g) => (
        <details key={g} className="rounded-xl border border-line p-3">
          <summary className="cursor-pointer text-sm font-semibold">{g}</summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {rows.filter((r) => r.group === g).map((r) => <ImageField key={r.key} label={r.label} value={r.own} fallback={r.fallback} onChange={async (url) => void (await save({ action: "image.set", key: r.key, url }, url ? "Picture saved" : "Default picture restored"))} />)}
          </div>
        </details>
      ))}
    </div>
  );
}
