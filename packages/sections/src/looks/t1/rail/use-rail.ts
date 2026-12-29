"use client";

// How the rail moves under a hand. It is pulled sideways, runs on a little
// when it is let go and stops with a piece in front; every hanger swings from
// its hook on the way, as clothes do. A tap on a piece that is turned away
// brings it to the front, and a tap on the one in front opens it.
//
// The places are written straight to the transforms, so a moving rail never
// renders anything; only the piece in front is told. A finger that goes up or
// down on it scrolls the page (`touch-action:pan-y`).

import { useCallback, useEffect, useRef, type RefObject } from "react";
import { WIDE } from "../windows";
import { around, BOX, loops, reachOf, spotOf } from "./spots";

/** Half of a hanger seen edge on, in widths of its photo. */
const EDGE = 0.16;
/** The spring that brings a piece to the front. */
const PULL = 62;
const DRAG = 12.5;
/** A rail let go of is read this far ahead (seconds of its speed), leans the
 *  way it was going, and passes no more than so many pieces. */
const THROW = 0.22;
const LEAN = 0.22;
const MOST = 3;
/** Past its last piece a short rail gives way, but only so much. */
const GIVE = 0.3;
/** Finger travel that is still a tap (px). */
const TAP = 6;
/** A push on the rail (px a second, a second) turns a hanger so many degrees a
 *  second, a second; so does the air it goes through. No hanger swings further
 *  than `FURTHEST`. */
const LAG = 0.022;
const AIR = 0.05;
const HARDEST = 9000;
const FURTHEST = 16;
/** The breath of air that goes along the rail when it is first seen, and the
 *  touch of a mouse that brushes past (degrees a second). */
const BREATH = 13;
const BRUSH = 16;
/** Untouched, it shows once a visit that it slides: this far, and back (ms). */
const SHOW_AFTER = 1300;
const SHOW_FOR = 420;
const SHOWN = 0.42;
let shown = false;

const within = (n: number, most: number) => Math.min(most, Math.max(-most, n));

interface RailParts {
  /** What is pulled. */
  room: RefObject<HTMLElement | null>;
  /** The hangers, in order. */
  line: RefObject<HTMLElement | null>;
}

interface Rail {
  /** Pieces of the shop; a rail that goes round holds each more than once. */
  pieces: number;
  /** The piece in front when the page opens. */
  start: number;
  rtl: boolean;
}

/** `onFace` hears which piece has come to the front, `onRest` where the rail
 *  has stopped. */
export function useRail({ room, line }: RailParts, { pieces, start, rtl }: Rail, onFace: (piece: number) => void, onRest: (piece: number) => void) {
  const bring = useRef<(hanger: number) => void>(() => {});

  useEffect(() => {
    const r = room.current;
    const l = line.current;
    if (!r || !l) return;

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const wide = window.matchMedia(WIDE);
    const hung = [...l.children] as HTMLElement[];
    const dims = hung.map((h) => h.querySelector<HTMLElement>("[data-dim]"));
    const count = hung.length;
    const round = loops(pieces);
    // In a shop read from right to left the next piece waits on the left.
    const side = rtl ? 1 : -1;
    const sways = hung.map((_, i) => ({ angle: 0, speed: 0, rate: (7.2 - (i % 3) * 0.45) ** 2, drag: 1.5 + (i % 2) * 0.25 }));

    let pos = start;
    let speed = 0;
    let goal = start;
    let front = start;
    let still = true;
    /** Pixels a finger goes for one piece. */
    let reach = 1;
    /** What the room shows of the line, from the front, in photo widths. */
    let from = 0;
    let to = 0;
    let frame = 0;
    let last = 0;
    let grip: { x: number; from: number; to: number; pulled: boolean; caught: boolean } | null = null;
    // The click that ends a pull opens nothing.
    let spent = false;

    const offset = (i: number) => (round ? around(pos - i, count) : pos - i);
    const allowed = (at: number) => (round ? at : Math.min(count - 1, Math.max(0, at)));
    const pieceAt = (at: number) => (((at % count) + count) % count) % pieces;

    const draw = () => {
      hung.forEach((h, i) => {
        const o = offset(i);
        const spot = spotOf(o, wide.matches);
        const x = side * spot.x;
        const seen = spot.seen && x > from && x < to;
        h.style.visibility = seen ? "visible" : "hidden";
        if (!seen) return;
        h.style.zIndex = String(spot.layer);
        h.style.transform = `translate3d(calc(var(--w)*${x.toFixed(4)}),0,0) rotateZ(${sways[i].angle.toFixed(3)}deg) rotateY(${(side * spot.turn).toFixed(2)}deg)`;
        // Where the round closes, one goes as the other comes.
        h.style.opacity = round ? String(Math.min(1, Math.max(0, (count / 2 - 0.15 - Math.abs(o)) * 3))) : "";
        const dim = dims[i];
        if (dim) dim.style.opacity = spot.dark.toFixed(3);
      });
      const now = allowed(Math.round(pos));
      if (now === front) return;
      front = now;
      onFace(pieceAt(now));
    };

    const step = (now: number) => {
      const dt = Math.min(Math.max((now - last) / 1000, 0.001), 1 / 30);
      last = now;
      const before = speed;
      if (grip?.pulled) {
        speed = speed * 0.4 + ((grip.to - pos) / dt) * 0.6;
        pos = grip.to;
      } else {
        speed += ((goal - pos) * PULL - speed * DRAG) * dt;
        pos += speed * dt;
      }
      const push = side * (within(((speed - before) / dt) * reach, HARDEST) * LAG + speed * reach * AIR);
      let moving = Boolean(grip?.pulled) || Math.abs(goal - pos) > 0.0004 || Math.abs(speed) > 0.004;
      const stands = !grip?.pulled && Math.abs(goal - pos) < 0.01 && Math.abs(speed) < 0.05;
      if (stands && !still) onRest(pieceAt(front));
      still = stands;
      for (const s of sways) {
        s.speed += (push - s.angle * s.rate - s.speed * s.drag) * dt;
        s.angle = within(s.angle + s.speed * dt, FURTHEST);
        if (Math.abs(s.angle) > 0.02 || Math.abs(s.speed) > 0.12) moving = true;
      }
      if (!moving) {
        pos = goal;
        speed = 0;
        for (const s of sways) s.angle = s.speed = 0;
      }
      draw();
      frame = moving ? requestAnimationFrame(step) : 0;
    };
    const run = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    };
    const measure = () => {
      const width = Math.max(1, hung[0].offsetWidth / BOX);
      const front = l.getBoundingClientRect().left - r.getBoundingClientRect().left;
      reach = reachOf(wide.matches) * width;
      from = -front / width - EDGE;
      to = (r.offsetWidth - front) / width + EDGE;
      draw();
    };
    const go = (to: number) => {
      goal = allowed(to);
      if (calm.matches) {
        pos = goal;
        speed = 0;
        draw();
        return onRest(pieceAt(front));
      }
      run();
    };

    // Before anyone has touched it.
    let hint = 0;
    const touched = () => {
      if (!hint) return;
      window.clearTimeout(hint);
      hint = 0;
      shown = true;
      if (goal !== Math.round(goal)) go(Math.round(goal));
    };

    const press = (e: PointerEvent) => {
      touched();
      spent = false;
      if (e.button !== 0 || !e.isPrimary) return;
      const caught = Math.abs(speed) > 0.3;
      if (caught) goal = pos;
      grip = { x: e.clientX, from: pos, to: pos, pulled: false, caught };
    };
    const move = (e: PointerEvent) => {
      if (!grip || !e.isPrimary) return;
      if (!grip.pulled) {
        if (Math.abs(e.clientX - grip.x) < TAP) return;
        Object.assign(grip, { pulled: true, x: e.clientX, from: pos });
        r.setPointerCapture(e.pointerId);
        r.dataset.held = "";
      }
      const to = grip.from + (side * (e.clientX - grip.x)) / reach;
      const end = allowed(to);
      grip.to = end + (to - end) * GIVE;
      if (!calm.matches) return run();
      pos = grip.to;
      draw();
    };
    const release = () => {
      if (!grip) return;
      const { pulled, caught, from } = grip;
      grip = null;
      delete r.dataset.held;
      if (!pulled && !caught) return;
      spent = true;
      const near = Math.round(pos);
      const to = Math.round(pos + (calm.matches ? 0 : speed * THROW) + (pulled ? Math.sign(pos - from) * LEAN : 0));
      go(Math.min(near + MOST, Math.max(near - MOST, to)));
    };

    /** The hanger an event came from, counted from the one in front. */
    const place = (target: EventTarget | null) => {
      const i = hung.findIndex((h) => target instanceof Node && h.contains(target));
      return i < 0 ? null : { i, away: Math.round(-offset(i)) };
    };
    const click = (e: MouseEvent) => {
      if (spent) {
        spent = false;
        e.preventDefault();
        return;
      }
      const at = place(e.target);
      if (!at || at.away === 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      go(Math.round(pos) + at.away);
    };
    const focus = (e: FocusEvent) => {
      const at = place(e.target);
      if (!at || at.away === 0 || !(e.target as HTMLElement).matches(":focus-visible")) return;
      touched();
      go(Math.round(pos) + at.away);
    };

    let idle = 0;
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      go(goal - (side * e.deltaX) / reach);
      window.clearTimeout(idle);
      idle = window.setTimeout(() => go(Math.round(goal)), 140);
    };
    const brush = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || grip || calm.matches || !e.movementX) return;
      const at = place(e.target);
      if (!at) return;
      sways[at.i].speed -= Math.sign(e.movementX) * BRUSH;
      run();
    };

    const stop = new AbortController();
    const { signal } = stop;
    r.addEventListener("pointerdown", press, { signal });
    r.addEventListener("pointermove", move, { signal });
    window.addEventListener("pointerup", release, { signal });
    window.addEventListener("pointercancel", release, { signal });
    r.addEventListener("click", click, { signal, capture: true });
    r.addEventListener("dragstart", (e) => e.preventDefault(), { signal });
    r.addEventListener("wheel", wheel, { signal, passive: false });
    l.addEventListener("focusin", focus, { signal });
    l.addEventListener("pointerover", brush, { signal });
    const size = new ResizeObserver(measure);
    size.observe(r);

    measure();
    bring.current = go;
    if (!calm.matches) {
      sways.forEach((s, i) => (s.speed = BREATH + (i % 4) * 2));
      run();
      if (!shown) {
        for (const kind of ["scroll", "wheel", "keydown"]) window.addEventListener(kind, touched, { signal, once: true, passive: true });
        hint = window.setTimeout(() => {
          if (count === 1) {
            sways[0].speed += BREATH * 2;
            hint = 0;
            shown = true;
            return run();
          }
          go(start + (start + 1 < count || round ? SHOWN : -SHOWN));
          hint = window.setTimeout(touched, SHOW_FOR);
        }, SHOW_AFTER);
      }
    }

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(hint);
      window.clearTimeout(idle);
      size.disconnect();
      stop.abort();
    };
  }, [room, line, pieces, start, rtl, onFace, onRest]);

  return useCallback((hanger: number) => bring.current(hanger), []);
}
