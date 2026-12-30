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

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!sharedAudioCtx) sharedAudioCtx = new Ctx();
    if (sharedAudioCtx.state === "suspended") void sharedAudioCtx.resume().catch(() => {});
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

if (typeof window !== "undefined") {
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "running") {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("touchstart", unlock);
    }
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("touchstart", unlock, { passive: true });
}

/** Plays the custom Nearwell order alert sound in foreground (falls back to synth tone if blocked). */
export function beep() {
  try {
    if ("vibrate" in navigator) navigator.vibrate([250, 100, 250, 100, 250]);
    const audio = new Audio("/sounds/order_alert.ogg");
    audio.volume = 1;
    audio.play().catch(() => {
      // Fallback synth chime if OGG playback is unavailable
      const ctx = getAudioContext();
      if (!ctx) return;
      const start = ctx.currentTime + 0.02;
      [880, 1174.66, 880, 1318.51].forEach((freq, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "triangle";
        o.frequency.value = freq;
        o.connect(g);
        g.connect(ctx.destination);
        const t = start + i * 0.22;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.32, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        o.start(t);
        o.stop(t + 0.22);
      });
    });
  } catch {
    /* audio blocked */
  }
}
