"use client";
import { useSyncExternalStore } from "react";
import { api } from "./fetcher";

export interface LiveOrder { code: string; status: string; etaMins: number | null; consult?: number }

const EVERY = 10_000;
const KEY = "mh_order_seen";
const NONE: LiveOrder[] = [];

/** Nothing more happens to an order in one of these states. */
export const isFinished = (status: string) => ["delivered", "cancelled", "returned_to_vendor"].includes(status);

/*
 * One reader for the whole shop. It asks every 10 seconds, but only while an order is running and the page is visible, so
 * a visitor without an order costs nothing.
 */
let user: number | null = null;
let live = NONE;
let last: Record<string, string> = {}; // newest known status, also after an order has left the live list
let hidden: string[] = [];
let readAt = 0;
let reading = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };

function plan() {
  clearTimeout(timer);
  if (user !== null && live.some((o) => !isFinished(o.status))) timer = setTimeout(() => void read(), EVERY);
}

async function read() {
  if (user === null || reading || document.hidden) return plan();
  const who = user;
  reading = true;
  try {
    const { orders } = await api<{ orders: LiveOrder[] }>("/api/v1/orders/live");
    if (who !== user) return;
    live = orders;
    last = { ...last, ...Object.fromEntries(orders.map((o) => [o.code, o.status])) };
    readAt = Date.now();
    tell();
  } catch {
    /* offline: the last status stays and the next round tries again */
  } finally {
    reading = false;
    plan();
  }
}

/** Reads again unless the last answer is younger than `ms`. */
export const refreshOrders = (ms = 0) => { if (Date.now() - readAt >= ms) void read(); };

export function setOrderUser(id: number | null) {
  if (id === user) return;
  user = id;
  live = NONE;
  last = {};
  readAt = 0;
  try { hidden = JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as string[]; } catch { hidden = []; }
  tell();
  void read();
}

/** Hides an ended order. It is tied to the status, so a later change shows again. */
export function dismissOrder(code: string, status: string) {
  const id = `${code}:${status}`;
  if (hidden.includes(id)) return;
  hidden = [...hidden, id].slice(-20);
  live = [...live];
  try { sessionStorage.setItem(KEY, JSON.stringify(hidden)); } catch { /* private window */ }
  tell();
}

const isHidden = (o: LiveOrder) => hidden.includes(`${o.code}:${o.status}`);

export function useLiveOrders() {
  return useSyncExternalStore(subscribe, () => live, () => NONE).filter((o) => !isHidden(o));
}

/** The newest status known for one order; undefined when nothing was read yet. */
export const useOrderStatus = (code: string) => useSyncExternalStore(subscribe, () => last[code], () => undefined);
