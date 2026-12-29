"use client";

import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import { motionSpeed } from "./motion-speed";

/** The name these animations go by. */
const GLIDE = "bk-glide";
/** One card's way at the kit's normal speed, and how much later the next one leaves. */
const GLIDE_MS = 520;
const NEXT_MS = 26;

/**
 * Cards that change places glide there. `remember` is called just before the
 * change: it notes where each card stands. Once the new order is drawn, every
 * card that is seen now starts from its old place; one that was not on the page
 * fades in. Only transform and opacity move, and a second change starts from
 * wherever the cards are at that moment.
 */
export function useGlidingCards(grid: RefObject<HTMLElement | null>): { remember: () => void } {
  const before = useRef<Map<Element, DOMRect> | null>(null);

  const remember = useCallback(() => {
    if (!grid.current || motionSpeed() === 0) return;
    before.current = new Map([...grid.current.children].map((card) => [card, card.getBoundingClientRect()]));
    // A press that changed nothing must not move the cards at some later change.
    requestAnimationFrame(() => (before.current = null));
  }, [grid]);

  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    if (!was || !grid.current) return;
    const cards = [...grid.current.children].filter((el): el is HTMLElement => el instanceof HTMLElement);
    // What is still gliding from the change before would be measured mid-way.
    for (const card of cards) for (const a of card.getAnimations()) if (a.id === GLIDE) a.cancel();

    const screen = window.innerHeight;
    const now = cards.map((card) => ({ card, to: card.getBoundingClientRect() }));
    const speed = motionSpeed();
    let nth = 0;
    for (const { card, to } of now) {
      const from = was.get(card);
      const seen = to.top < screen && to.bottom > 0;
      if (!seen && !(from && from.top < screen && from.bottom > 0)) continue;
      const timing = { id: GLIDE, duration: GLIDE_MS * speed, delay: NEXT_MS * speed * nth, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" as const };
      if (!from) {
        card.animate([{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, transform: "none" }], timing);
        nth++;
        continue;
      }
      const dx = from.x - to.x;
      // From just off the screen at most: a card from far down the list must not race past.
      const dy = Math.max(-to.top - to.height, Math.min(screen - to.top, from.y - to.y));
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      card.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)` },
          { transform: `translate(${dx * 0.42}px, ${dy * 0.42}px) scale(1.03)`, offset: 0.25 },
          { transform: "none" },
        ],
        timing,
      );
      nth++;
    }
  });

  return { remember };
}
