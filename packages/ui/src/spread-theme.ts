import { flushSync } from "react-dom";
import { MOTION } from "./motion";

/**
 * Changes the page from light to dark as a circle that opens from the pressed
 * button (or the search bar, for the command typed in it), and back as the dark
 * closing into it. The browser holds a picture of the old look while `change`
 * (setTheme) puts the new one on the page. Nowhere to open from, less motion
 * asked for, or a browser without view transitions: the look just changes.
 */
export function spreadTheme(from: Element | null, to: "light" | "dark", change: () => void): void {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!from || calm || typeof document.startViewTransition !== "function") {
    change();
    return;
  }

  const box = from.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  // Far enough to pass the corner that is furthest from it.
  const reach = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const closed = `circle(0px at ${x}px ${y}px)`;
  const opened = `circle(${Math.ceil(reach)}px at ${x}px ${y}px)`;

  const page = document.documentElement;
  page.dataset.themeSpread = to;
  const spread = document.startViewTransition(() => flushSync(change));
  // `ready` is refused when the browser skips the motion (a hidden tab, a second
  // press): the look has changed all the same.
  spread.ready.then(
    () => {
      const dark = to === "dark" ? "new" : "old";
      page.animate(
        { clipPath: to === "dark" ? [closed, opened] : [opened, closed] },
        { duration: MOTION.spread * 1000, easing: "cubic-bezier(0.5, 0, 0.2, 1)", fill: "both", pseudoElement: `::view-transition-${dark}(root)` },
      );
    },
    () => undefined,
  );
  void spread.finished.finally(() => {
    if (page.dataset.themeSpread === to) delete page.dataset.themeSpread;
  });
}
