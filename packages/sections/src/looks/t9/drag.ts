// Taking hold of a thing on the page. On a phone the same finger scrolls the
// page, so a touch only becomes a hold when its first move goes the way the
// thing itself moves; every other move is left to the page.

export type Way = "down" | "up" | "across" | "any";

export interface Hold {
  /** Taken hold of, at this place in the window. False: not now, let the page scroll. */
  take(x: number, y: number): boolean;
  move(x: number, y: number): void;
  drop(): void;
}

const GOES: Record<Way, (dx: number, dy: number) => boolean> = {
  down: (dx, dy) => dy > Math.abs(dx) * 0.8,
  up: (dx, dy) => -dy > Math.abs(dx) * 0.8,
  across: (dx, dy) => Math.abs(dx) > Math.abs(dy),
  any: () => true,
};

export function holdable(el: HTMLElement, way: Way, hold: Hold): () => void {
  const off = new AbortController();
  const { signal } = off;
  let touch: { id: number; x: number; y: number; state: "new" | "ours" | "page" } | null = null;

  el.addEventListener(
    "touchstart",
    (e) => {
      const first = e.changedTouches[0];
      if (touch || !first || e.touches.length > 1) return;
      touch = { id: first.identifier, x: first.clientX, y: first.clientY, state: "new" };
    },
    { signal, passive: true },
  );
  el.addEventListener(
    "touchmove",
    (e) => {
      const at = [...e.changedTouches].find((t) => t.identifier === touch?.id);
      if (!touch || !at || touch.state === "page") return;
      if (touch.state === "new") {
        const [dx, dy] = [at.clientX - touch.x, at.clientY - touch.y];
        if (Math.hypot(dx, dy) < 3) return;
        touch.state = e.cancelable && GOES[way](dx, dy) && hold.take(touch.x, touch.y) ? "ours" : "page";
        if (touch.state === "page") return;
      }
      e.preventDefault();
      hold.move(at.clientX, at.clientY);
    },
    { signal, passive: false },
  );
  const end = (e: TouchEvent) => {
    if (![...e.changedTouches].some((t) => t.identifier === touch?.id)) return;
    if (touch?.state === "ours") {
      // The finger was busy with this thing: no click comes after it.
      if (e.cancelable) e.preventDefault();
      hold.drop();
    }
    touch = null;
  };
  el.addEventListener("touchend", end, { signal });
  el.addEventListener("touchcancel", end, { signal });

  // A mouse has its own wheel to scroll with, so a press is a hold at once.
  let mouse: { x: number; y: number } | null = null;
  let carried = false;
  el.addEventListener(
    "pointerdown",
    (e) => {
      carried = false;
      if (e.pointerType === "touch" || e.button !== 0 || !hold.take(e.clientX, e.clientY)) return;
      mouse = { x: e.clientX, y: e.clientY };
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
    },
    { signal },
  );
  el.addEventListener(
    "pointermove",
    (e) => {
      if (!mouse || e.pointerType === "touch") return;
      carried ||= Math.hypot(e.clientX - mouse.x, e.clientY - mouse.y) > 5;
      hold.move(e.clientX, e.clientY);
    },
    { signal },
  );
  const let_go = (e: PointerEvent) => {
    if (!mouse || e.pointerType === "touch") return;
    mouse = null;
    hold.drop();
  };
  el.addEventListener("pointerup", let_go, { signal });
  el.addEventListener("pointercancel", let_go, { signal });
  // A mouse that lets go of what it carried sends a click as well, however
  // long it stood still first: that is the end of the carrying, not a press.
  // A press of the keyboard has no detail.
  el.addEventListener(
    "click",
    (e) => {
      if (!carried || e.detail === 0) return;
      carried = false;
      e.preventDefault();
      e.stopPropagation();
    },
    { signal, capture: true },
  );
  return () => off.abort();
}
