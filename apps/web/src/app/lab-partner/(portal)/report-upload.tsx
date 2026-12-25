"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { buttonClass } from "@/components/ui";
import { useRouter } from "next/navigation";

export function ReportUpload({ bookingId }: { bookingId: number }) {
  const router = useRouter();
  const toast = useToast();
  return (
    <label className={buttonClass("primary", "sm", "cursor-pointer")}>
      Upload report (PDF)
      <input type="file" accept="application/pdf,image/*" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const fd = new FormData();
        fd.set("file", f);
        try { await api(`/api/v1/lab/bookings/${bookingId}/report`, { form: fd }); toast("Report uploaded — customer notified"); router.refresh(); } catch (x) { toast((x as Error).message, "err"); }
      }} />
    </label>
  );
}
