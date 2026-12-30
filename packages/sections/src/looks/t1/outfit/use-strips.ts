import { useEffect, useRef, useState } from "react";
import type { End } from "./ring";

export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Where a chosen piece stands in its strip: a garment in the middle, a photo
 *  where the line starts. */
export type Stand = "middle" | "left" | "right";

/** Real pieces carry `data-plate`, their twins past the ends `data-twin`. */
const PIECES = "[data-plate],[data-twin]";
const REST_MS = 100;

/** The piece under a strip's middle line. There is none while the strip is
 *  folded away (a hidden editor frame) and has no middle. */
function inTheMiddle(strip: HTMLElement): HTMLElement | undefined {
  const box = strip.getBoundingClientRect();
  if (box.width === 0) return undefined;
  const mid = box.left + box.width / 2;
  return [...strip.querySelectorAll<HTMLElement>(PIECES)].find((el) => {
    const r = el.getBoundingClientRect();
    return r.left <= mid && r.right >= mid;
  });
}

const plateOf = (strip: HTMLElement, at: number) => strip.querySelector<HTMLElement>(`[data-plate="${at}"]`);

/** How far a strip is scrolled when this piece stands in its place. */
function scrollFor(strip: HTMLElement, plate: HTMLElement, stand: Stand): number {
  const spare = strip.clientWidth - plate.offsetWidth;
  return plate.offsetLeft - (stand === "middle" ? spare / 2 : stand === "right" ? spare : 0);
}

const isRing = (strip: HTMLElement) => strip.dataset.ring !== undefined;

/** Lets the twins in past both ends. The strip grows in front of its first
 *  piece, and moves on by as much, so nothing is seen of it. (Some browsers
 *  follow a snapped piece by themselves: the place is worked out from before.) */
function closeRing(strip: HTMLElement, plate: HTMLElement): void {
  const from = strip.scrollLeft - plate.offsetLeft;
  strip.dataset.ring = "";
  strip.scrollLeft = from + plate.offsetLeft;
}

/** From a twin to the piece it stands for, a whole round back. The two look the
 *  same, so nothing changes to the eye, and the strip can be pulled on. */
function comeHome(strip: HTMLElement): void {
  const twin = inTheMiddle(strip);
  const plate = twin?.dataset.twin && plateOf(strip, Number(twin.dataset.twin));
  if (plate) strip.scrollLeft += plate.offsetLeft - twin.offsetLeft;
}

/** An underdamped spring from 0 to 1: quick, a small overshoot, settles. */
function spring(t: number): number {
  const w = 8.5;
  const z = 0.68;
  const d = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t));
}
const SPRING_SECONDS = 1.15;

/**
 * Strips of clothes that a finger pulls. They are plain scrollers, so they move
 * the way everything else on the phone does.
 *
 * With `rings`, a strip has no end: past its last piece comes the first one
 * again, and before the first the last, so a pull either way finds a piece. The
 * ring closes once the page is alive (`data-ring`); until then a strip starts at
 * its first piece, as the server drew it.
 */
export function useStrips(strips: readonly (readonly unknown[])[], stand: Stand, rings: boolean) {
  const [picks, setPicks] = useState<number[]>(() => strips.map(() => 0));
  const scrollers = useRef<Array<HTMLDivElement | null>>([]);
  const frames = useRef<number[]>([]);

  useEffect(() => {
    const running = frames.current;
    const undo = scrollers.current.map((strip, row) => {
      if (!strip) return null;
      const close = rings && (strips[row]?.length ?? 0) > 1;
      // The piece on the middle line is the chosen one. The observer only says
      // that something crossed the line; which one is read off the strip.
      const io = new IntersectionObserver(
        () => {
          const piece = inTheMiddle(strip);
          if (!piece) return;
          if (close && !isRing(strip)) closeRing(strip, piece);
          const at = Number(piece.dataset.plate ?? piece.dataset.twin);
          setPicks((p) => (p[row] === at ? p : p.map((v, i) => (i === row ? at : v))));
        },
        { root: strip, rootMargin: "0px -49.5% 0px -49.5%" },
      );
      strip.querySelectorAll(PIECES).forEach((el) => io.observe(el));

      let held = false;
      let rest = 0;
      const moved = () => {
        window.clearTimeout(rest);
        if (!held) rest = window.setTimeout(() => !strip.style.scrollSnapType && comeHome(strip), REST_MS);
      };
      // Pull after pull, a strip is given no rest: then it steps home as the
      // next finger comes down.
      const hold = (e: TouchEvent) => {
        held = e.touches.length > 0;
        if (e.type === "touchstart") comeHome(strip);
        moved();
      };
      const touches = ["touchstart", "touchend", "touchcancel"] as const;
      strip.addEventListener("scroll", moved, { passive: true });
      touches.forEach((type) => strip.addEventListener(type, hold, { passive: true }));
      return () => {
        io.disconnect();
        window.clearTimeout(rest);
        strip.removeEventListener("scroll", moved);
        touches.forEach((type) => strip.removeEventListener(type, hold));
      };
    });
    return () => {
      undo.forEach((off) => off?.());
      running.forEach((id) => cancelAnimationFrame(id));
    };
  }, [strips, rings]);

  const release = (row: number) => {
    cancelAnimationFrame(frames.current[row] ?? 0);
    scrollers.current[row]?.style.removeProperty("scroll-snap-type");
  };

  // Snapping would fight the spring, so it is off while a strip travels.
  const travel = (row: number, strip: HTMLElement, plate: HTMLElement, delay: number) => {
    release(row);
    const from = strip.scrollLeft;
    const to = scrollFor(strip, plate, stand);
    const arrive = () => {
      strip.scrollLeft = to;
      release(row);
      comeHome(strip);
    };
    if (calm()) return arrive();
    strip.style.scrollSnapType = "none";
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now + delay;
      const t = Math.max(0, now - start) / 1000;
      if (t >= SPRING_SECONDS) return arrive();
      strip.scrollLeft = from + (to - from) * spring(t);
      frames.current[row] = requestAnimationFrame(step);
    };
    frames.current[row] = requestAnimationFrame(step);
  };

  /** Brings a piece to its place, past all that stand between. */
  const spin = (row: number, at: number, delay = 0) => {
    const strip = scrollers.current[row];
    const plate = strip && plateOf(strip, at);
    if (plate) travel(row, strip, plate, delay);
  };

  /** Brings the piece beside the chosen one, past the end too. */
  const turn = (row: number, end: End) => {
    const strip = scrollers.current[row];
    const n = strips[row]?.length ?? 0;
    const at = (picks[row] ?? 0) + (end === "after" ? 1 : -1);
    const twin = strip && isRing(strip) && (at < 0 || at >= n) ? strip.querySelector<HTMLElement>(`[data-side=${end}] [data-twin]`) : null;
    if (strip && twin) travel(row, strip, twin, 0);
    else spin(row, (at + n) % n);
  };

  return { picks, scrollers, release, spin, turn };
}
