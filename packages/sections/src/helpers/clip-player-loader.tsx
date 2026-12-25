"use client";
// Rendered only on a page that has a product clip. It fetches the player once
// the page has finished loading and the phone is free, so clips can never slow
// the first view, the photos or the order form.
import { useEffect } from "react";

export function ClipPlayerLoader() {
  useEffect(() => {
    let stop: (() => void) | undefined;
    let left = false;
    let idle: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      import("./clip-player").then(
        (m) => {
          if (!left) stop = m.startClipPlayer();
        },
        // The line dropped: the photos are the page, nothing is missing from it.
        (error: unknown) => console.warn("[clips] player not loaded", error),
      );
    };
    const whenFree = () => {
      // iPhones have no idle signal: a moment after the load does the same.
      if ("requestIdleCallback" in window) idle = window.requestIdleCallback(start, { timeout: 4000 });
      else timer = setTimeout(start, 1200);
    };
    if (document.readyState === "complete") whenFree();
    else window.addEventListener("load", whenFree, { once: true });
    return () => {
      left = true;
      window.removeEventListener("load", whenFree);
      if (idle !== undefined) window.cancelIdleCallback(idle);
      clearTimeout(timer);
      stop?.();
    };
  }, []);
  return null;
}
