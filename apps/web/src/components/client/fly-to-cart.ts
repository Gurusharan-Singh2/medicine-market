/** The product picture flies in an arc from the card into the cart, which then gives a small bump. */

const visible = (el: Element | null): el is HTMLElement => {
  const r = el?.getBoundingClientRect();
  return !!r && r.width > 0 && r.bottom > 0 && r.top < window.innerHeight;
};

/** In the open cart: its payment button. Else the cart bar when it shows, or the cart in the header (desktop) or in the bottom menu (phone). */
const findTarget = (inPanel: boolean) => (inPanel ? ["panel"] : ["bar", "header", "nav"]).map((t) => document.querySelector(`[data-cart-target="${t}"]`)).find(visible);

const SIZE = 72;

/** Call it in the click, right after the cart was changed. `from` is the button that was pressed. */
export function flyToCart(from: HTMLElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const inPanel = !!from.closest("[data-cart-panel]");
  if (inPanel && !from.closest("article")) return; // + in the list of the open cart: the item is already there
  const thumb = from.closest("article")?.querySelector<HTMLElement>("[data-thumb]") ?? null;
  const picture = (visible(thumb) ? thumb : from).getBoundingClientRect();
  const look = thumb?.cloneNode(true) as HTMLElement | undefined;
  // Two frames: with the first item, the cart bar appears only now.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const target = findTarget(inPanel);
    if (!target) return;
    const spot = (target.querySelector("[data-cart-spot]") ?? target).getBoundingClientRect();
    const dx = spot.left + spot.width / 2 - (picture.left + picture.width / 2);
    const dy = spot.top + spot.height / 2 - (picture.top + picture.height / 2);

    const outer = document.createElement("div");
    outer.setAttribute("aria-hidden", "true");
    outer.style.cssText = `position:fixed;z-index:60;pointer-events:none;width:${SIZE}px;height:${SIZE}px;left:${picture.left + picture.width / 2 - SIZE / 2}px;top:${picture.top + picture.height / 2 - SIZE / 2}px`;
    const inner = document.createElement("div");
    inner.style.cssText = "width:100%;height:100%;border-radius:50%;overflow:hidden;background:#fff;border:2px solid #fff;box-shadow:0 8px 24px rgb(16 40 28 / .28);display:grid;place-items:center";
    if (look) {
      look.className = "relative grid size-full place-items-center overflow-hidden";
      inner.append(look);
    } else inner.style.background = "var(--brand-500)";
    outer.append(inner);
    document.body.append(outer);

    const duration = Math.min(850, 480 + Math.hypot(dx, dy) * 0.35);
    // Sideways at an even speed, while up and down starts with a small jump: together they make the arc.
    outer.animate([{ transform: "translateX(0)" }, { transform: `translateX(${dx}px)` }], { duration, easing: "linear", fill: "forwards" });
    const jump = Math.min(70, Math.abs(dy) * 0.25 + 24);
    const fly = inner.animate(
      [
        { transform: "translateY(0) scale(1.25)", opacity: 1, easing: "cubic-bezier(.2,.7,.5,1)" },
        { transform: `translateY(${-jump}px) scale(1)`, opacity: 1, offset: 0.28, easing: "cubic-bezier(.5,0,.8,.5)" },
        { transform: `translateY(${dy}px) scale(.35)`, opacity: 0.7 },
      ],
      { duration, fill: "forwards" },
    );
    const done = () => {
      outer.remove();
      target.animate([{ transform: "scale(1)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }], { duration: 260, easing: "ease-out" });
    };
    fly.onfinish = done;
    fly.oncancel = () => outer.remove();
  }));
}
