"use client";
import { enablePush, pushState, type PushState } from "@/components/client/push";
import { useToast } from "@/components/client/toast";
import { Bell } from "lucide-react";
import { useEffect, useState } from "react";

/** Asks a pharmacy or rider to turn on notifications on this device, so that new orders reach them when the page is closed. */
export function PushBanner({ publicKey }: { publicKey: string | null }) {
  const toast = useToast();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (publicKey) void pushState().then(setState); }, [publicKey]);
  if (!publicKey || state === null || state === "on" || state === "unsupported") return null;
  const help = state === "blocked" ? "Notifications are blocked. Allow them for this site in your browser settings." : state === "ios" ? "On iPhone: tap Share, then Add to Home Screen, and open the site from there." : null;
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-warn-bg p-3.5 text-warn">
      <Bell className="size-6 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1 text-sm font-semibold">{help ?? "Get a message for new orders, also when this page is closed"}</p>
      {!help && (
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const s = await enablePush(publicKey);
              setState(s);
              if (s === "on") toast("Notifications are on");
            } catch (e) {
              toast((e as Error).message, "err");
            } finally {
              setBusy(false);
            }
          }}
          className="h-10 shrink-0 rounded-xl bg-warn px-4 text-sm font-bold text-white disabled:opacity-60"
        >
          Turn on
        </button>
      )}
    </div>
  );
}
