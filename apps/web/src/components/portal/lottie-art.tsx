"use client";
import { cn } from "@/lib/utils";
import { useEffect, useRef, useState } from "react";

/**
 * Plays a Lottie file in place of a picture. The picture shows first, and stays for people who asked their device
 * for less motion or when the file can't load. The player is fetched only when the animation is on screen.
 */
export function LottieArt({ src, poster, className }: { src: string; poster: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let gone = false;
    let anim: { destroy: () => void; play: () => void; pause: () => void } | null = null;
    let started = false;
    const seen = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return anim?.pause();
      if (started) return anim?.play();
      started = true;
      void Promise.all([import("lottie-web/build/player/lottie_light"), fetch(src).then((r) => (r.ok ? r.json() : Promise.reject(new Error("no animation"))))])
        .then(([m, animationData]) => {
          if (gone) return;
          anim = m.default.loadAnimation({ container: el, renderer: "svg", loop: true, autoplay: true, animationData });
          setPlaying(true);
        })
        .catch(() => {}); // the picture is still there
    });
    seen.observe(el);
    return () => { gone = true; seen.disconnect(); anim?.destroy(); };
  }, [src]);

  return (
    <div className={cn("relative", className)} aria-hidden>
      <img src={poster} alt="" className={cn("absolute inset-0 h-full w-full object-contain", playing && "opacity-0")} />{/* eslint-disable-line @next/next/no-img-element -- small SVG */}
      <div ref={box} className="absolute inset-0" />
    </div>
  );
}
