"use client";
// Rendered only on a page that has a product clip. It fetches the player once
// the page has finished loading and the phone is free, so clips can never slow
// the first view, the photos or the order form.
import { useEffect } from "react";
import { whenIdle } from "./when-idle";

export function ClipPlayerLoader() {
  useEffect(() => {
    let stop: (() => void) | undefined;
    let left = false;
    const callOff = whenIdle(() => {
      import("./clip-player").then(
        (m) => {
          if (!left) stop = m.startClipPlayer();
        },
        // The line dropped: the photos are the page, nothing is missing from it.
        (error: unknown) => console.warn("[clips] player not loaded", error),
      );
    });
    return () => {
      left = true;
      callOff();
      stop?.();
    };
  }, []);
  return null;
}
