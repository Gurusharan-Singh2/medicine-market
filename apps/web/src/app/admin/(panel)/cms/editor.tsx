"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { ImageField } from "@/components/portal/image-field";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { Bold, Heading2, Italic, Link2, List } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

/** Minimal rich-text editor (contentEditable + formatting commands). HTML is sanitised server-side on save and on render. */
export function PostEditor({ categories }: { categories: { id: number; name: string }[] }) {
  const toast = useToast();
  const router = useRouter();
  const ed = useRef<HTMLDivElement>(null);
  const [f, setF] = useState({ title: "", slug: "", excerpt: "", categoryId: categories[0]?.id ?? 0, tags: "", authorName: "", seoTitle: "", seoDescription: "", publishAt: "", imageUrl: "" });
  const cmd = (c: string, v?: string) => { document.execCommand(c, false, v); ed.current?.focus(); };
  return (
    <div className="space-y-3">
      <h2 className="font-bold">New article</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value, slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") })} /></Field>
        <Field label="URL slug"><Input value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} /></Field>
        <Field label="Category"><Select value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: Number(e.target.value) })}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="Author"><Input value={f.authorName} onChange={(e) => setF({ ...f, authorName: e.target.value })} /></Field>
        <Field label="Tags (comma separated)"><Input value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} /></Field>
        <Field label="Schedule publish (optional)"><Input type="datetime-local" value={f.publishAt} onChange={(e) => setF({ ...f, publishAt: e.target.value })} /></Field>
        <Field label="SEO title" className="sm:col-span-2"><Input value={f.seoTitle} onChange={(e) => setF({ ...f, seoTitle: e.target.value })} /></Field>
        <Field label="SEO description / excerpt" className="sm:col-span-2"><Textarea value={f.excerpt} onChange={(e) => setF({ ...f, excerpt: e.target.value, seoDescription: e.target.value })} /></Field>
      </div>
      <ImageField label="Cover picture" value={f.imageUrl} onChange={(imageUrl) => setF({ ...f, imageUrl })} hint="Wide picture, about 1280 × 720. Without one, the topic picture is used." />
      <div className="rounded-xl border border-line has-[[contenteditable]:focus]:border-brand-500">
        <div className="flex gap-1 border-b border-line p-1">
          {[[Bold, "bold"], [Italic, "italic"], [List, "insertUnorderedList"]].map(([I, c]) => { const Ic = I as typeof Bold; return <button key={c as string} type="button" onClick={() => cmd(c as string)} className="grid size-8 place-items-center rounded hover:bg-bg-2"><Ic className="size-4" /></button>; })}
          <button type="button" onClick={() => cmd("formatBlock", "h2")} className="grid size-8 place-items-center rounded hover:bg-bg-2"><Heading2 className="size-4" /></button>
          <button type="button" onClick={() => { const u = window.prompt?.("Link URL (https://…)"); if (u) cmd("createLink", u); }} className="grid size-8 place-items-center rounded hover:bg-bg-2"><Link2 className="size-4" /></button>
        </div>
        <div ref={ed} contentEditable suppressContentEditableWarning className="prose-article min-h-48 p-3 text-sm focus:outline-none" />
      </div>
      <Button onClick={async () => {
        try {
          await api("/api/v1/admin/actions", { body: { action: "post.save", ...f, publishAt: f.publishAt ? new Date(f.publishAt).toISOString() : null, body: ed.current?.innerHTML ?? "" } });
          toast("Saved as draft");
          router.refresh();
        } catch (e) { toast((e as Error).message, "err"); }
      }}>Save draft</Button>
    </div>
  );
}
