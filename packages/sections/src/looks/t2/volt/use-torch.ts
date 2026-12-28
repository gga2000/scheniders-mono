"use client";

// The light of the opening: switched on, the room goes dark and a pool of light
// comes out of the phone's flash and follows the finger. This only writes where
// the light stands (--x, --y and its size --r, on the slide); the dark photo,
// the words and the tiles read it in Volt's CSS.

import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { buzz, clamp, useFrames, useStill } from "../../t5/press";

/** How far the light stays behind: a slow walk out of the flash, then close to the finger. In milliseconds. */
const WALK = 360;
const FOLLOW = 70;
/** Close enough to stop drawing, in pixels. */
const THERE = 0.4;
/** How near its first place may be to the photo's edge, in parts of the light. */
const MOST = 0.72;

interface Light {
  x: number;
  y: number;
  r: number;
}

export interface Torch {
  lit: boolean;
  /** It is on, or was on before: what only the light shows is worth loading. */
  used: boolean;
  /** The shopper has moved the light at least once. */
  moved: boolean;
  toggle: () => void;
  /** Goes on the photo's box: the light jumps to the finger that comes down, and walks with the mouse. */
  hold: { onPointerDown: (e: PointerEvent) => void; onPointerMove: (e: PointerEvent) => void };
}

/** The middle of `el` as `box` sees it. */
const middleOf = (el: HTMLElement | null, box: DOMRect) => {
  const at = el?.getBoundingClientRect();
  return at && { x: at.left + at.width / 2 - box.left, y: at.top + at.height / 2 - box.top };
};

/** `slide` carries the light, `room` is the photo's box, `flash` the lens it comes out of (none: the middle), `aim`
 *  what it walks to first (none: the middle), `line` the words that stand on the photo and turn dark where the light falls. */
export function useTorch({
  slide,
  room,
  flash,
  aim,
  line,
}: {
  slide: RefObject<HTMLElement | null>;
  room: RefObject<HTMLElement | null>;
  flash: RefObject<HTMLElement | null>;
  aim: RefObject<HTMLElement | null>;
  line: RefObject<HTMLElement | null>;
}): Torch {
  const still = useStill();
  const [lit, setLit] = useState(false);
  const [used, setUsed] = useState(false);
  const [moved, setMoved] = useState(false);
  const at = useRef<Light>({ x: 0, y: 0, r: 0 });
  const to = useRef<Light>({ x: 0, y: 0, r: 0 });
  const behind = useRef(WALK);

  const wake = useFrames(slide, (elapsed) => {
    const now = at.current;
    const end = to.current;
    const step = still ? 1 : 1 - Math.exp(-elapsed / behind.current);
    now.x += (end.x - now.x) * step;
    now.y += (end.y - now.y) * step;
    now.r += (end.r - now.r) * step;
    const far = Math.max(Math.abs(end.x - now.x), Math.abs(end.y - now.y), Math.abs(end.r - now.r));
    if (far <= THERE) at.current = { ...end };
    const style = slide.current?.style;
    for (const key of ["x", "y", "r"] as const) style?.setProperty(`--${key}`, `${at.current[key].toFixed(1)}px`);
    return far > THERE;
  });

  const place = useCallback(
    (x: number, y: number) => {
      const box = room.current?.getBoundingClientRect();
      if (!box) return;
      to.current = { ...to.current, x: x - box.left, y: y - box.top };
      behind.current = FOLLOW;
      setMoved(true);
      wake.current();
    },
    [room, wake],
  );

  // A finger that moves. At the top of the page there is nothing to scroll to
  // above, so a thumb that goes down there is for the light alone: left to the
  // browser, the gesture would be taken for a scroll and the light would stay
  // behind. Any other gesture scrolls, with the light under the finger.
  useEffect(() => {
    const box = room.current;
    if (!lit || !box) return;
    let from: number | null = null;
    let forLight = false;
    const down = (e: TouchEvent) => {
      from = e.touches[0].clientY;
      forLight = false;
    };
    const move = (e: TouchEvent) => {
      const finger = e.touches[0];
      if (from !== null) forLight = window.scrollY <= 0 && finger.clientY > from;
      from = null;
      if (forLight && e.cancelable) e.preventDefault();
      place(finger.clientX, finger.clientY);
    };
    box.addEventListener("touchstart", down, { passive: true });
    box.addEventListener("touchmove", move, { passive: false });
    return () => {
      box.removeEventListener("touchstart", down);
      box.removeEventListener("touchmove", move);
    };
  }, [lit, room, place]);

  const toggle = () => {
    const box = room.current?.getBoundingClientRect();
    if (!box) return;
    if (!lit) {
      const words = line.current?.getBoundingClientRect();
      if (words) {
        slide.current?.style.setProperty("--ox", `${words.left - box.left}px`);
        slide.current?.style.setProperty("--oy", `${words.top - box.top}px`);
      }
      const r = clamp(Math.min(box.width, box.height) * 0.36, 110, 230);
      const end = middleOf(aim.current, box) ?? { x: box.width / 2, y: box.height * 0.58 };
      at.current = { ...(middleOf(flash.current, box) ?? { x: box.width / 2, y: box.height / 2 }), r: 0 };
      // Most of the light stays in the photo, whatever the window has cut off of it.
      to.current = { x: clamp(end.x, r * MOST, box.width - r * MOST), y: clamp(end.y, r * MOST, box.height - r * MOST), r };
      behind.current = WALK;
      wake.current();
    }
    buzz(12);
    setUsed(true);
    setLit(!lit);
  };

  const follow = (e: PointerEvent) => {
    if (lit) place(e.clientX, e.clientY);
  };

  return { lit, used, moved, toggle, hold: { onPointerDown: follow, onPointerMove: follow } };
}
