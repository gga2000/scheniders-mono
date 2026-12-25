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
  let mouse = false;
  el.addEventListener(
    "pointerdown",
    (e) => {
      if (e.pointerType === "touch" || e.button !== 0) return;
      mouse = hold.take(e.clientX, e.clientY);
      if (!mouse) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
    },
    { signal },
  );
  el.addEventListener(
    "pointermove",
    (e) => {
      if (mouse && e.pointerType !== "touch") hold.move(e.clientX, e.clientY);
    },
    { signal },
  );
  const let_go = (e: PointerEvent) => {
    if (!mouse || e.pointerType === "touch") return;
    mouse = false;
    hold.drop();
  };
  el.addEventListener("pointerup", let_go, { signal });
  el.addEventListener("pointercancel", let_go, { signal });
  return () => off.abort();
}
