"use client";
import { HOME_CITY } from "@/lib/home-city";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import type * as L from "leaflet";

export interface MapPoint {
  lat: number;
  lng: number;
  label?: string;
  /** Own colour, and a ring around the chosen one. With `id` and the map's onSelect the dot can be clicked. */
  color?: string;
  selected?: boolean;
  id?: string;
  /** "pin": a drop pin, which can be dragged when the map has onPick. */
  kind?: "home" | "store" | "rider" | "pin";
}

const COLORS = { home: "#1f9d5c", store: "#0f9b9b", rider: "#1d63b8", pin: "#168048" };

const PIN_SVG = `<svg width="44" height="58" viewBox="0 0 44 58" aria-hidden="true"><ellipse cx="22" cy="54" rx="9" ry="3.500" opacity=".25"/><path d="M22 0C9.500 0 0 9.500 0 21.500 0 36 22 54 22 54s22-18 22-32.500C44 9.500 34.500 0 22 0z" fill="${COLORS.pin}"/><circle cx="22" cy="21" r="8.500" fill="#fff"/></svg>`;

/**
 * Lightweight Leaflet map using OpenStreetMap tiles (no API key needed for development).
 * - `points`: markers; `path`: polyline (route visualisation); `onPick`: click / drag to choose a location.
 */
export function Map({ points = [], path = [], onPick, className = "h-64", center, zoomPosition = "topleft", circles, onSelect }: { points?: MapPoint[]; path?: { lat: number; lng: number }[]; onPick?: (p: { lat: number; lng: number }) => void; className?: string; center?: { lat: number; lng: number }; zoomPosition?: L.ControlPosition; circles?: { lat: number; lng: number; km: number; label?: string }[]; onSelect?: (id: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const lib = useRef<typeof L | null>(null);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const drawRef = useRef(draw);
  drawRef.current = draw;

  useEffect(() => {
    let cancelled = false;
    void import("leaflet").then((mod) => {
      if (cancelled || !el.current || map.current) return;
      const Lf = (mod as unknown as { default?: typeof L }).default ?? (mod as unknown as typeof L);
      lib.current = Lf;
      const c = center ?? points[0] ?? HOME_CITY;
      const m = Lf.map(el.current, { zoomControl: false, attributionControl: true }).setView([c.lat, c.lng], 14);
      Lf.control.zoom({ position: zoomPosition }).addTo(m);
      Lf.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap contributors" }).addTo(m);
      layer.current = Lf.layerGroup().addTo(m);
      m.on("click", (e: L.LeafletMouseEvent) => pickRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
      map.current = m;
      drawRef.current(); // with the points of now, not those from before Leaflet was loaded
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
    for (const c of circles ?? []) {
      const ring = Lf.circle([c.lat, c.lng], { radius: c.km * 1000, color: "#2563c9", weight: 1.5, opacity: 0.6, fillOpacity: 0.05, interactive: false }).addTo(layer.current);
      if (!points.length || circles!.length === 1) m.fitBounds(ring.getBounds(), { padding: [16, 16] });
    }
    for (const p of points) {
      if (p.kind === "pin") {
        const pin = Lf.marker([p.lat, p.lng], { icon: Lf.divIcon({ html: PIN_SVG, className: "", iconSize: [44, 58], iconAnchor: [22, 54] }), draggable: !!pickRef.current, keyboard: false });
        pin.on("dragend", () => pickRef.current?.({ lat: pin.getLatLng().lat, lng: pin.getLatLng().lng }));
        pin.addTo(layer.current);
        bounds.push([p.lat, p.lng]);
        continue;
      }
      const color = COLORS[p.kind ?? "home"];
      const marker = Lf.circleMarker([p.lat, p.lng], { radius: p.selected ? 12 : p.kind === "rider" ? 9 : 8, color: p.selected ? "#13231b" : "#fff", weight: 3, fillColor: p.color ?? color, fillOpacity: 1, bubblingMouseEvents: !p.id });
      if (p.id) marker.on("click", () => selectRef.current?.(p.id!));
      if (p.label) marker.bindTooltip(p.label);
      marker.addTo(layer.current);
      bounds.push([p.lat, p.lng]);
    }
    if (path.length > 1) Lf.polyline(path.map((p) => [p.lat, p.lng] as [number, number]), { color: "#1d63b8", weight: 4, opacity: 0.7, dashArray: "6 6" }).addTo(layer.current);
    if (circles?.length === 1) return; // the circle decides what is in view
    if (bounds.length > 1) m.fitBounds(bounds, { padding: [30, 30], maxZoom: 16 });
    else if (bounds.length === 1) m.setView(bounds[0]!, Math.max(m.getZoom(), 15), { animate: points[0]?.kind !== "pin" }); // a pin can move again before the animation ends
  }

  useEffect(draw, [points, path, circles]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={el} className={`z-0 w-full overflow-hidden rounded-card border border-line ${className}`} role="application" aria-label="Map" />;
}
