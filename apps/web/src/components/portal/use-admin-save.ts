"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Posts an admin action, shows the result as a toast and refreshes the page data. Resolves to true on success. */
export function useAdminSave() {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function save(body: Record<string, unknown> & { action: string }, done = "Saved") {
    setBusy(true);
    try {
      await api("/api/v1/admin/actions", { body });
      toast(done);
      router.refresh();
      return true;
    } catch (e) {
      toast((e as Error).message, "err");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { save, busy };
}
