"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

export function DeleteRx({ id }: { id: number }) {
  const router = useRouter();
  const toast = useToast();
  const button = useRef<HTMLButtonElement>(null);
  const [confirm, setConfirm] = useState(false);
  return (
    <button
      ref={button}
      onClick={async () => {
        if (!confirm) { setConfirm(true); setTimeout(() => setConfirm(false), 3000); return; }
        try {
          await api(`/api/v1/prescriptions?id=${id}`, { method: "DELETE" });
          toast("Prescription deleted");
          // The refresh renews only the first batch of the list, so take the card away here as well.
          button.current?.closest<HTMLElement>("[data-rx]")?.setAttribute("hidden", "");
          router.refresh();
        } catch (e) { toast((e as Error).message, "err"); }
      }}
      className={`absolute right-3 top-3 flex h-9 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-white shadow ${confirm ? "bg-danger" : "bg-ink/70 hover:bg-ink"}`}
      aria-label="Delete prescription"
    >
      <Trash2 className="size-4" /> {confirm && "Delete?"}
    </button>
  );
}
