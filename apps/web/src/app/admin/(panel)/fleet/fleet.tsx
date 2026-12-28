"use client";
import { api } from "@/components/client/fetcher";
import { Map } from "@/components/client/map";
import { useRealtime } from "@/components/client/realtime";
import { Badge, Card, Stat } from "@/components/ui";
import { statusLabel } from "@/lib/utils";
import { useCallback, useEffect, useState } from "react";

interface F { partners: { id: number; name: string; lat: number; lng: number; seen: string; job: { code: string; status: string } | null }[]; liveOrders: number }

export function Fleet() {
  const [f, setF] = useState<F | null>(null);
  const load = useCallback(() => api<F>("/api/v1/admin/fleet").then(setF).catch(() => {}), []);
  useEffect(() => void load(), [load]);
  useRealtime({ partner_location: (d) => setF((cur) => cur && { ...cur, partners: cur.partners.map((p) => (p.id === Number(d.partnerId) ? { ...p, lat: Number(d.lat), lng: Number(d.lng) } : p)) }), order_updated: () => void load(), partner_status: () => void load() }, { onPoll: () => void load(), pollMs: 10000 });
  if (!f) return null;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Live fleet</h1>
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Partners online" value={f.partners.length} />
        <Stat label="On a delivery" value={f.partners.filter((p) => p.job).length} />
        <Stat label="Live orders" value={f.liveOrders} />
      </div>
      <Map className="h-[420px]" points={f.partners.map((p) => ({ lat: p.lat, lng: p.lng, kind: "rider" as const, label: `${p.name}${p.job ? ` · #${p.job.code}` : " · idle"}` }))} />
      <Card className="divide-y divide-line">
        {f.partners.map((p) => <div key={p.id} className="flex justify-between px-4 py-2 text-sm"><span>{p.name}</span>{p.job ? <Badge tone="blue">#{p.job.code} · {statusLabel(p.job.status)}</Badge> : <Badge tone="green">Idle</Badge>}</div>)}
      </Card>
      <p className="text-xs text-ink-3">Locations are recorded only while partners are online. Browser tracking pauses in the background; the native app will use background location (see docs/mobile-apps.md).</p>
    </div>
  );
}
