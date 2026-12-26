"use client";
import { Sheet } from "@/components/client/sheet";
import { Menu } from "lucide-react";
import { useState } from "react";
import { PortalLogout } from "./logout";
import { GroupNav } from "./nav";
import type { NavGroup } from "./shells";

export function AdminMobileMenu({ groups }: { groups: NavGroup[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="flex flex-col items-center gap-0.5 pb-1 pt-2 text-[11px] font-medium text-ink-3"><Menu className="size-5" aria-hidden /> Menu</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Menu">
        <GroupNav groups={groups} onPick={() => setOpen(false)} />
        <PortalLogout className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-line text-sm font-semibold" />
      </Sheet>
    </>
  );
}
