// A change that moves things about the page (a piece leaves the cart, the
// others take its room). The browser glides each part that the stylesheet
// names (`view-transition-name`) from its old place to its new one. Where it
// can't, or the shopper asked for less motion, the change is simply there.

import { flushSync } from "react-dom";

/** `then` runs once the change is on the page, as part of the same move. */
export function glide(change: () => void, then?: () => void): void {
  const move = () => {
    flushSync(change);
    then?.();
  };
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (calm || typeof document.startViewTransition !== "function") return move();
  document.startViewTransition(move);
}
