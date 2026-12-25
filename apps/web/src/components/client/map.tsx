"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import type * as L from "leaflet";

export interface MapPoint {
  lat: number;
  lng: number;
  label?: string;
  kind?: "home" | "store" | "rider";
}

const COLORS = { home: "#1f9d5c", store: "#0f9b9b", rider: "#1d63b8" };

/**
 * Lightweight Leaflet map using OpenStreetMap tiles (no API key needed for development).
 * - `points`: markers; `path`: polyline (route visualisation); `onPick`: click / drag to choose a location.
 */
export function Map({ points = [], path = [], onPick, className = "h-64", center }: { points?: MapPoint[]; path?: { lat: number; lng: number }[]; onPick?: (p: { lat: number; lng: number }) => void; className?: string; center?: { lat: number; lng: number } }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const lib = useRef<typeof L | null>(null);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;

  useEffect(() => {
    let cancelled = false;
    void import("leaflet").then((mod) => {
      if (cancelled || !el.current || map.current) return;
      const Lf = (mod as unknown as { default?: typeof L }).default ?? (mod as unknown as typeof L);
      lib.current = Lf;
      const c = center ?? points[0] ?? { lat: 26.8467, lng: 80.9462 };
      const m = Lf.map(el.current, { zoomControl: true, attributionControl: true }).setView([c.lat, c.lng], 14);
      Lf.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap contributors" }).addTo(m);
      layer.current = Lf.layerGroup().addTo(m);
      m.on("click", (e: L.LeafletMouseEvent) => pickRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
      map.current = m;
      draw();
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function draw() {
    const Lf = lib.current;
    const m = map.current;
    if (!Lf || !m || !layer.current) return;
    layer.current.clearLayers();
    const bounds: [number, number][] = [];
    for (const p of points) {
      const color = COLORS[p.kind ?? "home"];
      const marker = Lf.circleMarker([p.lat, p.lng], { radius: p.kind === "rider" ? 9 : 8, color: "#fff", weight: 3, fillColor: color, fillOpacity: 1 });
      if (p.label) marker.bindTooltip(p.label);
      marker.addTo(layer.current);
      bounds.push([p.lat, p.lng]);
    }
    if (path.length > 1) Lf.polyline(path.map((p) => [p.lat, p.lng] as [number, number]), { color: "#1d63b8", weight: 4, opacity: 0.7, dashArray: "6 6" }).addTo(layer.current);
    if (bounds.length > 1) m.fitBounds(bounds, { padding: [30, 30], maxZoom: 16 });
    else if (bounds.length === 1) m.setView(bounds[0]!, Math.max(m.getZoom(), 15));
  }

  useEffect(draw, [points, path]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={el} className={`z-0 w-full overflow-hidden rounded-card border border-line ${className}`} role="application" aria-label="Map" />;
}
