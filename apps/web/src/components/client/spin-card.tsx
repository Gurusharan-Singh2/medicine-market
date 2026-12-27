"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { giftDay, giftLines, giftName, giftRule, slices, turnTo } from "@/lib/spin";
import { cn } from "@/lib/utils";
import type { SpinState, WheelGift } from "@medical/core";
import { Check, Copy, Gift } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

/** As it comes from the API: dates are text. */
export interface SpinData {
  gifts: SpinState["gifts"];
  won: (Omit<NonNullable<SpinState["won"]>, "expiresAt"> & { expiresAt: string }) | null;
}

const SPIN_MS = 4200;
const FILL = ["#ffd23f", "#ffffff"];

/** Slice 0 is at the left, where the pointer is, and its words read from left to right there. */
export function Wheel({ gifts, turn = 0, className }: { gifts: WheelGift[]; turn?: number; className?: string }) {
  const n = gifts.length;
  const step = 360 / n;
  const at = (r: number, deg: number) => `${200 - r * Math.cos((deg * Math.PI) / 180)} ${200 - r * Math.sin((deg * Math.PI) / 180)}`;
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden>
      <circle cx="200" cy="200" r="199" fill="#ffe89a" />
      <g className="spin-turn" style={{ transform: `rotate(${turn}deg)`, transitionDuration: turn ? `${SPIN_MS}ms` : "0ms" }}>
        {gifts.map((g, i) => {
          const [big, small] = giftLines(g);
          return (
            <g key={i}>
              <path d={`M200 200L${at(178, i * step - step / 2)}A178 178 0 0 1 ${at(178, i * step + step / 2)}Z`} fill={n % 2 && i === n - 1 ? "#bfe8cf" : FILL[i % 2]} />
              <g transform={`rotate(${i * step} 200 200)`} fill="#123524" textAnchor="middle" fontWeight="800">
                <text x="90" y="205" fontSize={big.length > 4 ? 28 : 34}>{big}</text>
                <text x="90" y="225" fontSize="15">{small}</text>
              </g>
            </g>
          );
        })}
      </g>
      {Array.from({ length: 24 }, (_, i) => <circle key={i} cx={200 - 188.5 * Math.cos((i * Math.PI) / 12)} cy={200 - 188.5 * Math.sin((i * Math.PI) / 12)} r="4" fill="#c98a00" opacity={i % 2 ? 1 : 0.5} />)}
      <circle cx="200" cy="200" r="42" fill="#fff" />
      <circle cx="200" cy="200" r="33" fill="#e5484d" />
    </svg>
  );
}

/** One spin per order, on the order page. The server decides the gift; the wheel only shows it. */
export function SpinCard({ code, data, justPlaced, onDone }: { code: string; data: SpinData; justPlaced: boolean; onDone: () => void }) {
  const toast = useToast();
  // The wheel stays after the spin; coming back later shows only the gift.
  const [gifts, setGifts] = useState(data.won ? [] : slices(data.gifts));
  const [won, setWon] = useState(data.won);
  const [turn, setTurn] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [fresh, setFresh] = useState(false);
  const result = useRef<HTMLHeadingElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  // Delivery starts the gift: the order page reloads its data while it is open.
  useEffect(() => { if (data.won && !spinning) setWon(data.won); }, [data.won, spinning]);
  useEffect(() => { if (fresh) result.current?.focus({ preventScroll: true }); }, [fresh]);

  async function spin() {
    setSpinning(true);
    try {
      const r = await api<{ gifts: WheelGift[]; index: number; won: NonNullable<SpinData["won"]> }>(`/api/v1/orders/${code}/spin`, { method: "POST" });
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (r.index >= 0) {
        const wheel = slices(r.gifts);
        setGifts(wheel);
        setTurn(turnTo(r.index, wheel.length, calm ? 0 : 6, calm ? 0 : Math.random() * 2 - 1) || 0.01);
      }
      timer.current = setTimeout(() => { setWon(r.won); setSpinning(false); setFresh(true); onDone(); }, r.index < 0 || calm ? 0 : SPIN_MS + 350);
    } catch (e) {
      setSpinning(false);
      toast((e as Error).message, "err");
      onDone();
    }
  }

  const button = "mt-4 inline-flex h-12 items-center justify-center rounded-xl bg-white px-6 text-[15px] font-bold text-brand-700 hover:bg-brand-50 disabled:opacity-80";
  return (
    <section aria-label="Spin the wheel" className="relative isolate overflow-hidden rounded-3xl bg-[linear-gradient(180deg,#0f6b3c,#1a8a50)] text-white">
      <div className={cn("relative overflow-hidden px-5 py-6 md:px-8", gifts.length > 0 && "min-h-[216px]")}>
      <div className={cn("relative z-10", gifts.length > 0 ? "max-w-[calc(100%-150px)] sm:max-w-[calc(100%-190px)] md:max-w-md" : "max-w-lg")}>
        {justPlaced && <p role="status" className="mb-3 flex items-center gap-2 text-sm font-bold"><span className="order-pop grid size-6 shrink-0 place-items-center rounded-full bg-white text-brand-600"><Check className="size-4 stroke-[3]" aria-hidden /></span> Order placed</p>}
        {won ? (
          <div className={cn(fresh && "order-pop origin-left")}>
            <h2 ref={result} tabIndex={-1} className="flex items-center gap-2 text-2xl font-extrabold leading-tight tracking-tight outline-none md:text-3xl">{!gifts.length && <Gift className="size-7 shrink-0 text-[#ffd23f]" aria-hidden />} You won {giftName(won).replace("Free", "free")}</h2>
            <p className="mt-1 text-[15px] text-white/90">{giftRule(won)}</p>
            {won.kind === "coupon" && !won.used && (
              <button type="button" onClick={() => { void navigator.clipboard?.writeText(won.code); toast("Code copied"); }} className="mt-3 flex min-h-12 w-full max-w-xs items-center justify-between gap-2 rounded-xl border-2 border-dashed border-[#ffd23f] px-2.5 text-left" aria-label={`Copy code ${won.code}`}>
                <b className="text-[15px] sm:text-lg sm:tracking-wide">{won.code}</b> <Copy className={cn("size-4 shrink-0", gifts.length > 0 && "max-[400px]:hidden")} aria-hidden />
              </button>
            )}
            <p className="mt-2 text-[13px] text-white/90">
              {won.used ? "You used this gift." : `${won.started ? "Ready to use" : "Starts when this order is delivered"}. ${won.kind === "coupon" ? "Enter the code in your cart" : "It is added to your next cart by itself"}. Ends ${giftDay(won.expiresAt)}.`}
            </p>
            {won.started && !won.used && <Link href="/medicines" className={button}>Shop now</Link>}
          </div>
        ) : (
          <>
            <h2 className="text-2xl font-extrabold leading-tight tracking-tight md:text-3xl">You have 1 free spin</h2>
            <p className="mt-1 text-[15px] text-white/90">Every spin wins a gift for your next order.</p>
            <button type="button" onClick={spin} disabled={spinning} className={button}>{spinning ? "Good luck…" : "Spin now"}</button>
          </>
        )}
      </div>
      {gifts.length > 0 && (
        <div className="absolute -right-[150px] top-1/2 -z-0 size-[300px] -translate-y-1/2 sm:-right-[160px] sm:size-[350px] md:right-6 md:size-[330px]">
          <Wheel gifts={gifts} turn={turn} className="size-full" />
          <svg viewBox="0 0 34 30" className="absolute -left-4 top-1/2 w-9 -translate-y-1/2" aria-hidden><path d="M32 15 13 27a11.5 11.5 0 1 1 0-24Z" fill="#e5484d" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" /><circle cx="12" cy="15" r="4" fill="#fff" /></svg>
        </div>
      )}
      </div>
      {!won && gifts.length > 0 && <details className="relative z-10 bg-black/15 px-5 py-2.5 text-[13px] text-white/95 md:px-8">
              <summary className="w-fit cursor-pointer py-1 font-semibold underline underline-offset-2">Gifts and chances</summary>
              <ul className="mt-1 space-y-1">{data.gifts.map((g) => <li key={g.id}><b>{giftName(g)}</b> ({g.chance}%): {giftRule(g)[0]!.toLowerCase() + giftRule(g).slice(1)}</li>)}</ul>
              <p className="mt-1">A gift starts when this order is delivered. Free delivery does not cover a surge charge.</p>
            </details>}
      {fresh && <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">{Array.from({ length: 26 }, (_, i) => <i key={i} className="spin-paper" style={{ left: `${(i * 37) % 100}%`, background: ["#ffd23f", "#fff", "#ff8a65", "#8fd3ff"][i % 4], animationDelay: `${(i % 9) * 90}ms` }} />)}</div>}
    </section>
  );
}
