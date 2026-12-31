"use client";

import { useCallback, useState } from "react";

const STEP = 30;
/** The next goods are put in this far before the end is reached. */
const AHEAD = "1200px";

/** Draws a long list as it is scrolled: how many to show, and the ref for a mark at its end. Starts again when `of` changes. */
export function useShownCount(total: number, of: string) {
  const [shown, setShown] = useState({ of, count: STEP });
  if (shown.of !== of) setShown({ of, count: STEP });
  const { count } = shown;

  const more = useCallback(
    (mark: HTMLElement | null) => {
      if (!mark) return;
      const watch = new IntersectionObserver((seen) => {
        // `count` stands in the deps, so a mark still in view after a step is seen again.
        if (seen.some((s) => s.isIntersecting)) setShown({ of, count: count + STEP });
      }, { rootMargin: AHEAD });
      watch.observe(mark);
      return () => watch.disconnect();
    },
    [of, count],
  );
  return { count: Math.min(count, total), more };
}
