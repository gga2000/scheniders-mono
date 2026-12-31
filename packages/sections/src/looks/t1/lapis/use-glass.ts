"use client";

// The magnifying glass on a product's page. A moment after the page opens it
// goes to the finest part of the piece by itself and shows it, then leaves the
// piece free again and lies at the lower corner of the photos. A hand can take
// it anywhere: it shows, exactly and enlarged, what is under it, and stays
// where it is laid. A tap sends it to the piece, the next one sends it back.
// The photos can be swiped along under it.
//
// Its place at rest is the stylesheet's (skin.tsx); once it is moved, its
// place is written here straight to the transforms, so moving it never renders
// anything again.

import { useCallback, useEffect, useRef } from "react";
import { lineCarriesClips } from "../../../helpers/clip-connection";
import { finest, ofOurs } from "./finest";
import { apart, between, inside, leaning, middleOf, pull, radiusOf, rests, still, TAP, type Drawn, type Point } from "./lens-motion";

export const CLOSE = 2.2;

/** Under a finger the glass is drawn this far up, in half widths of it, so the
 *  finger does not lie on what it shows. */
const LIFT = 0.6;
/** Laid down this near its corner, in half widths, it goes home. */
const NEAR = 1;
/** Untouched, it goes to the piece after this long (ms): first the piece is seen
 *  whole. */
const SHOW_AFTER = 1300;
/** It shows it this long, the way there included. */
const SHOWS = 2900;

export interface GlassParts {
  /** The box over the photos the glass moves in. */
  view: Drawn;
  /** Drawn by the stylesheet, seen by nobody: where it may be laid, and where
   *  it lies at rest. */
  room: Drawn;
  home: Drawn;
  lens: Drawn;
  /** The same photos again, enlarged, seen through the glass. */
  copy: Drawn;
  /** The row of photos under it, which a phone swipes. */
  track: Drawn;
}

export interface GlassNews {
  /** It lies on a photo, or in its corner. */
  onLaid: (laid: boolean) => void;
  /** From now on the photos in it are worth their larger files: a hand has taken
   *  it, or it goes to the piece by itself on a line that carries them. */
  onLook: () => void;
}

/** Hands back a tap on the glass. */
export function useGlass({ view, room, home, lens, copy, track }: GlassParts, { onLaid, onLook }: GlassNews): () => void {
  const tap = useRef<() => void>(() => {});

  useEffect(() => {
    const v = view.current;
    const r = room.current;
    const h = home.current;
    const l = lens.current;
    const c = copy.current;
    const row = track.current;
    const seen = c?.firstElementChild;
    if (!v || !r || !h || !l || !c || !row || !seen) return;

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const turning = [...l.querySelectorAll<HTMLElement>("[data-turns]")];
    const side = getComputedStyle(v).direction === "rtl" ? -1 : 1;

    const at = still();
    let laid = false;
    /** Where it was laid, as a share of the box: a new width keeps it there. */
    let share: Point = { x: 0.5, y: 0.5 };
    let turn = 0;
    // Until it is first moved, the stylesheet has it.
    let moved = false;
    let frame = 0;
    let last = 0;

    const goal = (): Point => (laid ? { x: share.x * v.clientWidth, y: share.y * v.clientHeight } : middleOf(h));
    const radius = () => radiusOf(turning[0]);
    const lean = () => leaning(at, middleOf(h), turning[0], side);
    const draw = () => {
      l.style.transform = `translate3d(${at.x}px,${at.y}px,0)`;
      c.style.transform = `scale(${CLOSE}) translate3d(${-at.x}px,${-at.y}px,0)`;
      for (const part of turning) part.style.rotate = `${turn}deg`;
    };
    const take = () => {
      cancelAnimationFrame(frame);
      l.dataset.glass = "held";
      if (moved) return;
      Object.assign(at, middleOf(h));
      moved = true;
      draw();
    };
    const down = () => {
      Object.assign(at, still(), goal());
      turn = lean();
      draw();
    };
    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      pull(at, goal(), dt);
      if (rests(at, goal())) return down();
      turn += (lean() - turn) * 0.2;
      draw();
      frame = requestAnimationFrame(step);
    };
    /** Laid at a place, or without one back in its corner. */
    const go = (to?: Point) => {
      take();
      laid = !!to;
      if (to) share = { x: to.x / v.clientWidth, y: to.y / v.clientHeight };
      l.dataset.glass = laid ? "laid" : "home";
      onLaid(laid);
      if (calm.matches) return down();
      last = performance.now();
      frame = requestAnimationFrame(step);
    };

    /** The photo in sight, and the same one again in the glass. */
    const inSight = () => {
      const box = v.getBoundingClientRect();
      const middle = box.left + box.width / 2;
      const cells = [...row.querySelectorAll("[data-at]")];
      const at = cells.findIndex((e) => {
        const b = e.getBoundingClientRect();
        return b.left <= middle && b.right >= middle;
      });
      return [cells[at], seen.querySelectorAll("[data-at]")[at]].map((cell) => cell?.querySelector("img"));
    };
    /** The finest part of the photo that is in sight; else a little below the middle. */
    const spot = (): Point => {
      const box = v.getBoundingClientRect();
      const [photo] = inSight();
      const place = { x: v.clientWidth / 2, y: v.clientHeight * 0.58 };
      if (photo) {
        const b = photo.getBoundingClientRect();
        const css = getComputedStyle(photo);
        const pad = { x: parseFloat(css.paddingLeft), y: parseFloat(css.paddingTop) };
        const w = b.width - pad.x - parseFloat(css.paddingRight);
        const t = b.height - pad.y - parseFloat(css.paddingBottom);
        const fit = Math[css.objectFit === "contain" ? "min" : "max"](w / photo.naturalWidth, t / photo.naturalHeight);
        const wide = photo.naturalWidth * fit;
        const tall = photo.naturalHeight * fit;
        const fine = ofOurs(photo) ?? finest(photo, (radius() * 2) / CLOSE / Math.min(wide, tall));
        if (fine) {
          place.x = b.left - box.left + pad.x + (w - wide) / 2 + fine.x * wide;
          // No higher than its photo: above that stands the name.
          place.y = b.top - box.top + Math.max(pad.y + (t - tall) / 2 + fine.y * tall, radius() * 1.1);
        }
      }
      return inside(place, r);
    };

    const stop = new AbortController();
    const { signal } = stop;
    // Nobody has touched the page yet: it goes to the piece, once its photos are
    // there. While it lies there a finger that goes up or down on it scrolls
    // the page (`data-shows`). It goes home when it has shown it, or as soon as
    // something is done beside it.
    let untouched = !calm.matches;
    let showing = false;
    let wait = 0;
    const show = () => {
      if (!untouched) return;
      const late = inSight().find((photo) => photo && !photo.complete);
      if (late) return late.addEventListener("load", show, { once: true, signal });
      showing = true;
      l.dataset.shows = "";
      if (lineCarriesClips()) onLook();
      go(spot());
      wait = window.setTimeout(leave, SHOWS);
    };
    wait = window.setTimeout(show, SHOW_AFTER);
    /** From now on it is where the shopper wants it. */
    const touched = () => {
      window.clearTimeout(wait);
      untouched = showing = false;
      delete l.dataset.shows;
    };
    const leave = () => {
      if (showing && !grip) go();
      touched();
    };
    const beside = (e: Event) => {
      if (e.target instanceof Node && l.contains(e.target)) return;
      leave();
    };

    tap.current = () => {
      touched();
      onLook();
      go(laid ? undefined : spot());
    };

    const point = (e: PointerEvent): Point => {
      const box = v.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };
    let grip: { from: Point; dx: number; dy: number; moving: boolean; time: number } | null = null;
    // The click that ends a move is not a tap.
    let carried = false;

    const press = (e: PointerEvent) => {
      carried = false;
      if (e.button !== 0 || !e.isPrimary) return;
      untouched = false;
      grip = { from: point(e), dx: 0, dy: 0, moving: false, time: e.timeStamp };
    };
    const move = (e: PointerEvent) => {
      if (!grip || !e.isPrimary) return;
      const p = point(e);
      if (!grip.moving) {
        if (apart(p, grip.from) < TAP) return;
        if (showing && e.pointerType === "touch" && Math.abs(p.y - grip.from.y) > Math.abs(p.x - grip.from.x)) {
          grip = null;
          return;
        }
        touched();
        take();
        onLook();
        Object.assign(grip, { dx: at.x - p.x, dy: at.y - p.y, moving: true });
        l.setPointerCapture(e.pointerId);
      }
      if (e.pointerType === "touch") grip.dy += (Math.min(grip.dy, -radius() * LIFT) - grip.dy) * 0.14;
      const to = { x: between(p.x + grip.dx, 0, v.clientWidth), y: between(p.y + grip.dy, 0, v.clientHeight) };
      const dt = Math.max(e.timeStamp - grip.time, 1) / 1000;
      grip.time = e.timeStamp;
      Object.assign(at, to, { vx: (to.x - at.x) / dt, vy: (to.y - at.y) / dt });
      turn += (lean() - turn) * 0.35;
      draw();
    };
    const release = () => {
      if (!grip) return;
      carried = grip.moving;
      grip = null;
      if (!carried) return;
      // It is laid down, not thrown.
      Object.assign(at, { vx: at.vx * 0.2, vy: at.vy * 0.2 });
      go(apart(at, middleOf(h)) < radius() * NEAR ? undefined : inside(at, r));
    };
    const click = (e: MouseEvent) => {
      if (!carried) return;
      carried = false;
      e.preventDefault();
      e.stopPropagation();
    };

    const resize = new ResizeObserver(() => {
      if (!moved || grip) return;
      cancelAnimationFrame(frame);
      down();
    });
    resize.observe(v);

    l.addEventListener("pointerdown", press, { signal });
    l.addEventListener("pointermove", move, { signal });
    window.addEventListener("pointerup", release, { signal });
    window.addEventListener("pointercancel", release, { signal });
    l.addEventListener("click", click, { signal, capture: true });
    l.addEventListener("dragstart", (e) => e.preventDefault(), { signal });
    // The photos in the glass pass with the photos under it.
    row.addEventListener("scroll", () => (seen.scrollLeft = row.scrollLeft), { signal, passive: true });
    for (const touch of ["pointerdown", "wheel", "scroll", "keydown"]) window.addEventListener(touch, beside, { signal, passive: true, capture: true });

    return () => {
      window.clearTimeout(wait);
      cancelAnimationFrame(frame);
      resize.disconnect();
      stop.abort();
    };
  }, [view, room, home, lens, copy, track, onLaid, onLook]);

  return useCallback(() => tap.current(), []);
}
