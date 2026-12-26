"use client";
import { api } from "@/components/client/fetcher";
import { portalOfPath, PORTALS } from "@/lib/portals";
import { LogOut } from "lucide-react";

/** Signs out of this portal only and shows its login page. */
export function PortalLogout({ className, label = "Log out", iconOnly }: { className?: string; label?: string; iconOnly?: boolean }) {
  return (
    <button
      className={className}
      aria-label={iconOnly ? label : undefined}
      onClick={async () => {
        const { login } = PORTALS[portalOfPath(location.pathname)];
        await api("/api/v1/auth/logout", { method: "POST" }).catch(() => {});
        location.assign(login);
      }}
    >
      <LogOut className="size-5" aria-hidden /> {!iconOnly && label}
    </button>
  );
}
