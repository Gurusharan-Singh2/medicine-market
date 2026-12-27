/** [top %, width, opacity, seconds for one crossing, start (0–1), only on wide screens] */
const CLOUDS: [number, string, number, number, number, boolean?][] = [
  [3, "14rem", 0.13, 95, 0.62],
  [11, "8rem", 0.2, 62, 0.18],
  [19, "18rem", 0.11, 120, 0.4],
  [29, "10rem", 0.19, 74, 0.86],
  [37, "15rem", 0.13, 104, 0.05],
  [45, "11rem", 0.1, 84, 0.52],
  [58, "20rem", 0.08, 130, 0.55, true],
  [72, "12rem", 0.1, 88, 0.25, true],
  [84, "18rem", 0.08, 115, 0.85, true],
];

/** Soft clouds that pass slowly behind a login page. Decoration only: they stand still for people who want less motion. */
export function Sky() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {CLOUDS.map(([top, width, opacity, secs, at, wide], i) => (
        <svg key={i} viewBox="0 0 200 92" className={`cloud ${wide ? "max-md:hidden" : ""}`} style={{ top: `${top}%`, width, opacity, animationDuration: `${secs}s`, animationDelay: `${-secs * at}s`, ["--at" as string]: `${100 - at * 130}vw` }} fill="#fff">
          <path d="M34 90a28 28 0 0 1-3-55.800A34 34 0 0 1 92 20a27 27 0 0 1 41 13 22 22 0 0 1 28 14 21.600 21.600 0 0 1 6 43Z" />
        </svg>
      ))}
    </div>
  );
}

/** A headline whose words ride in one after the other; the last one leans forward again and again. */
export function RidingTitle({ text }: { text: string }) {
  const words = text.split(" ");
  return (
    <>
      {words.map((w, i) => <span key={i}>{i > 0 && " "}<span className="ride-in" style={{ animationDelay: `${i * 110}ms` }}><span className={i === words.length - 1 ? "ride-lean" : undefined}>{w}</span></span></span>)}
    </>
  );
}
