import { ActionButton } from "@/components/portal/action-button";
import { Badge, Card, statusTone, Table, Td } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate, statusLabel } from "@/lib/utils";
import { can, getSetting, imageFor } from "@medical/core";
import { blogCategories, blogPosts, db } from "@medical/database";
import { desc, eq } from "drizzle-orm";
import { PostCover } from "./cover";
import { PostEditor } from "./editor";

const A = "/api/v1/admin/actions";

export default async function Cms() {
  const u = await requireUser({ roles: ["admin", "support"], permission: "cms.write" });
  const [images, posts, cats] = await Promise.all([getSetting("images"), db.select({ p: blogPosts, cat: blogCategories.name, catSlug: blogCategories.slug }).from(blogPosts).innerJoin(blogCategories, eq(blogCategories.id, blogPosts.categoryId)).orderBy(desc(blogPosts.id)), db.select().from(blogCategories)]);
  const publish = can(u.role, "cms.publish");
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Wellness CMS</h1>
      <p className="text-sm text-ink-3">Workflow: Draft → In review → Approved by a named medical reviewer → Published (optionally scheduled). Editing a post sends it back to draft. AI-assisted drafts must go through the same editorial and medical review.</p>
      <Table head={["Article", "Category", "Status", "Reviewer", "Publish at", ""]}>
        {posts.map(({ p, cat, catSlug }) => (
          <tr key={p.id}>
            <Td><b>{p.title}</b><div className="text-xs text-ink-3">/{p.slug}{p.isDemo ? " · demo" : ""}</div><div className="mt-2"><PostCover postId={p.id} value={p.imageUrl ?? ""} fallback={imageFor(images, `article:${catSlug}`)} /></div></Td>
            <Td>{cat}</Td>
            <Td><Badge tone={statusTone(p.status)}>{statusLabel(p.status)}</Badge></Td>
            <Td className="text-xs">{p.reviewerName ?? "—"}</Td>
            <Td className="text-xs">{fmtDate(p.publishAt)}</Td>
            <Td><div className="flex flex-wrap gap-1">
              {p.status === "draft" && <ActionButton url={A} body={{ action: "post.transition", postId: p.id, to: "in_review" }} done="Sent for review">Submit for review</ActionButton>}
              {publish && p.status === "in_review" && <ActionButton url={A} body={{ action: "post.transition", postId: p.id, to: "approved", reviewerCredentials: "MBBS" }} askReason reasonLabel="Reviewer name" done="Approved">Approve (medical)</ActionButton>}
              {publish && p.status === "approved" && <ActionButton url={A} body={{ action: "post.transition", postId: p.id, to: "published" }} variant="primary" done="Published">Publish</ActionButton>}
              {publish && p.status === "published" && <ActionButton url={A} body={{ action: "post.transition", postId: p.id, to: "archived" }} variant="ghost" done="Archived">Archive</ActionButton>}
            </div></Td>
          </tr>
        ))}
      </Table>
      <Card className="p-4"><PostEditor categories={cats.map((c) => ({ id: c.id, name: c.name }))} /></Card>
    </div>
  );
}
