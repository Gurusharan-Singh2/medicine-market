import type { CSSProperties } from "react";

/** Same flakes on the server and in the browser, spread by the golden ratio so that they never line up. */
const part = (n: number) => (n * 0.618034) % 1;

/**
 * Snow falling behind the content of a themed block (styles: `.snow` in globals.css). Phones only, like the themes.
 * The parent must be positioned and have its own stacking context. The flakes stay still for people who turned animations off.
 */
export function Snow({ flakes = 22 }: { flakes?: number }) {
  return (
    <div className="snow md:hidden" aria-hidden>
      {Array.from({ length: flakes }, (_, i) => {
        const star = i % 4 === 0;
        const time = (star ? 6 : 8) + part(i + 3) * 5;
        const style = { left: `${(part(i + 1) * 97).toFixed(1)}%`, opacity: (0.55 + part(i + 5) * 0.4).toFixed(2), "--fall": `${time.toFixed(1)}s`, "--start": `-${(part(i * 7 + 2) * time).toFixed(1)}s`, "--size": `${star ? 12 + (i % 3) * 2 : 3 + (i % 3)}px` } as CSSProperties;
        return <i key={i} className={star ? "snow-star" : undefined} style={style}>{star && "❄\uFE0E"}</i>;
      })}
    </div>
  );
}
