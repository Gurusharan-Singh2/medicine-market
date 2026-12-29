import { cleanHtml } from "./sanitize";

const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const decode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

export interface ArticleBody {
  html: string;
  /** Its h2 headings, for "On this page". */
  headings: { id: string; text: string }[];
  minutes: number;
}

/** Clean HTML of an article, with an id on each h2. Leaves out what the page already says above it: the summary and the demo warning. */
export function articleBody(body: string, { excerpt, isDemo }: { excerpt: string; isDemo: boolean }): ArticleBody {
  const headings: ArticleBody["headings"] = [];
  const html = cleanHtml(body)
    .replace(/<p>([\s\S]*?)<\/p>/g, (p, inner: string) => {
      const text = decode(plain(inner));
      return text === excerpt.trim() || (isDemo && text.startsWith("Demo article:")) ? "" : p;
    })
    .replace(/<h2>([\s\S]*?)<\/h2>/g, (_, inner: string) => {
      const text = decode(plain(inner));
      const base = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "part";
      let id = base;
      for (let n = 2; headings.some((h) => h.id === id); n++) id = `${base}-${n}`;
      headings.push({ id, text });
      return `<h2 id="${id}">${inner}</h2>`;
    });
  return { html, headings, minutes: Math.max(1, Math.round(plain(body).split(" ").length / 200)) };
}
