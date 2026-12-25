"use client";
import { api } from "@/components/client/fetcher";
import { disablePush } from "@/components/client/push";
import { Button } from "@/components/ui";
import { useRouter } from "next/navigation";

export function LogoutButton({ className }: { className?: string }) {
  const router = useRouter();
  return (
    <Button variant="outline" className={className ?? "w-full"} onClick={async () => { await disablePush(); await api("/api/v1/auth/logout", { method: "POST" }); router.push("/"); router.refresh(); }}>
      Log out
    </Button>
  );
}
