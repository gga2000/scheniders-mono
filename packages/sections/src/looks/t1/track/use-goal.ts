"use client";

// The rules of the goal in the shop's opening: a tapped piece is shot at, a
// second tap opens it, the piece that was hit comes forward, and every goal is
// shouted. Untouched, the ball is kicked once a visit by itself.

import { useEffect, type RefObject } from "react";
import { motionSpeed } from "../../../helpers/motion-speed";
import { goalIn } from "./goal";

/** So much larger than the others the chosen piece hangs, nearer to the shopper:
 *  the price before the goal is its price. */
const CHOSEN = 1.3;
const SHOW_AFTER = 1300;
let shown = false;

/** `onHit` hears which piece was chosen. */
export function useGoal(open: RefObject<HTMLElement | null>, pieces: number, onHit: (piece: number) => void) {
  useEffect(() => {
    const room = open.current;
    const list = room?.querySelector<HTMLElement>("[data-goal=goods]");
    if (!room || !list) return;
    const goal = goalIn(room, {
      places: () => [...list.children] as HTMLElement[],
      large: CHOSEN,
      next: (chosen, of) => (chosen + 1) % of,
      chose: onHit,
      shouts: () => true,
    });
    if (!goal) return;

    let hint = 0;
    const touched = () => {
      shown = true;
      window.clearTimeout(hint);
    };
    const tap = (e: MouseEvent) => {
      const piece = goal.pieceOf(e.target);
      if (piece < 0 || piece === goal.chosen() || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      goal.kickAt(piece);
    };
    const focus = (e: FocusEvent) => {
      const piece = goal.pieceOf(e.target);
      if (piece >= 0 && piece !== goal.chosen() && (e.target as HTMLElement).matches(":focus-visible")) goal.choose(piece);
    };

    const stop = new AbortController();
    const { signal } = stop;
    list.addEventListener("click", tap, { signal, capture: true });
    list.addEventListener("focusin", focus, { signal });
    list.addEventListener("dragstart", (e) => e.preventDefault(), { signal });
    for (const kind of ["pointerdown", "scroll", "wheel", "keydown"]) window.addEventListener(kind, touched, { signal, once: true, passive: true });
    const watch = new IntersectionObserver(
      ([{ isIntersecting }]) => {
        window.clearTimeout(hint);
        if (isIntersecting && !shown && motionSpeed()) hint = window.setTimeout(() => (touched(), goal.kickAt(1 % pieces)), SHOW_AFTER);
      },
      { threshold: 0.6 },
    );
    watch.observe(list);

    return () => {
      window.clearTimeout(hint);
      watch.disconnect();
      stop.abort();
      goal.stop();
    };
  }, [open, pieces, onHit]);
}
