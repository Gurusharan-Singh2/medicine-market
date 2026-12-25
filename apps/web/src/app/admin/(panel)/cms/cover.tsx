"use client";
import { ImageField } from "@/components/portal/image-field";
import { useAdminSave } from "@/components/portal/use-admin-save";

/** Changes only the cover picture, so a published article stays published. */
export function PostCover({ postId, value, fallback }: { postId: number; value: string; fallback: string | null }) {
  const { save } = useAdminSave();
  return <ImageField label="Cover" value={value} fallback={fallback} onChange={async (imageUrl) => void (await save({ action: "post.cover", postId, imageUrl }, "Cover saved"))} />;
}
