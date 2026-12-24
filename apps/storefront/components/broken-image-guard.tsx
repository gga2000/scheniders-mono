"use client";

import { useEffect } from "react";

/** A picture that finished loading with nothing in it. */
function isBroken(img: HTMLImageElement): boolean {
  return img.complete && img.naturalWidth === 0 && Boolean(img.currentSrc);
}

/**
 * Marks a picture that failed to load, so globals.css draws a quiet
 * placeholder instead of the browser's broken-image glyph and the alt text
 * cut off beside it. One listener for the whole store: every section draws
 * its own pictures and any of them can miss on a weak connection. A picture
 * that loads later (a new `src`, a retry) loses the mark.
 */
export function BrokenImageGuard() {
  useEffect(() => {
    const onError = (e: Event) => {
      if (e.target instanceof HTMLImageElement) e.target.dataset.broken = "";
    };
    const onLoad = (e: Event) => {
      if (e.target instanceof HTMLImageElement) delete e.target.dataset.broken;
    };
    // `error` and `load` do not bubble; the capture phase still sees them.
    document.addEventListener("error", onError, true);
    document.addEventListener("load", onLoad, true);
    // Pictures that failed before this ran.
    for (const img of document.images) if (isBroken(img)) img.dataset.broken = "";
    return () => {
      document.removeEventListener("error", onError, true);
      document.removeEventListener("load", onLoad, true);
    };
  }, []);
  return null;
}
