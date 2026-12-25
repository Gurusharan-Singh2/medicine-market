"use client";
import { useEffect, useRef } from "react";
import { api } from "./fetcher";

/**
 * Subscribes to Socket.IO events from the realtime service. Falls back to polling (`onPoll`) every
 * `pollMs` so pages keep working when the realtime service or Redis is unavailable.
 */
export function useRealtime(events: Record<string, (data: Record<string, unknown>) => void>, opts: { order?: string; pollMs?: number; onPoll?: () => void } = {}) {
  const handlers = useRef(events);
  handlers.current = events;
  const poll = useRef(opts.onPoll);
  poll.current = opts.onPoll;

  useEffect(() => {
    let socket: { disconnect: () => void } | null = null;
    let stopped = false;
    void (async () => {
      try {
        const { token, url } = await api<{ token: string; url: string }>(`/api/v1/realtime/token${opts.order ? `?order=${opts.order}` : ""}`);
        const { io } = await import("socket.io-client");
        if (stopped) return;
        const s = io(url, { auth: { token }, transports: ["websocket", "polling"], reconnectionDelayMax: 10000 });
        for (const ev of Object.keys(handlers.current)) s.on(ev, (d: Record<string, unknown>) => handlers.current[ev]?.(d));
        socket = s;
      } catch {
        /* realtime unavailable — polling continues */
      }
    })();
    const t = setInterval(() => poll.current?.(), opts.pollMs ?? 15000);
    return () => {
      stopped = true;
      clearInterval(t);
      socket?.disconnect();
    };
  }, [opts.order, opts.pollMs]);
}

/** Short alert tone for new requests (works once the user has interacted with the page). */
export function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      o.connect(g);
      g.connect(ctx.destination);
      g.gain.setValueAtTime(0.25, ctx.currentTime + i * 0.35);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.35 + 0.25);
      o.start(ctx.currentTime + i * 0.35);
      o.stop(ctx.currentTime + i * 0.35 + 0.26);
    }
    if ("vibrate" in navigator) navigator.vibrate([200, 100, 200]);
  } catch {
    /* audio blocked */
  }
}
