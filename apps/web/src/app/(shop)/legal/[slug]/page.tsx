import { DemoNotice } from "@/components/ui";
import { cleanHtml } from "@/lib/sanitize";
import { db, legalDocuments } from "@medical/database";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";

export default async function Legal({ params }: { params: Promise<{ slug: string }> }) {
  const [d] = await db.select().from(legalDocuments).where(eq(legalDocuments.slug, (await params).slug)).limit(1);
  if (!d) notFound();
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <h1 className="text-xl font-bold">{d.title}</h1>
      {d.status !== "approved" && <DemoNotice>Draft — requires professional legal review before production launch.</DemoNotice>}
      <div className="prose-article" dangerouslySetInnerHTML={{ __html: cleanHtml(d.body) }} />
    </div>
  );
}
