"use client";

// A horizontal scroll-snap track that knows which slide is showing. The
// browser does the swiping; this only reads the position and jumps.

import { useCallback, useEffect, useRef, useState } from "react";

export function useSnap(length: number) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(0);
  useEffect(() => {
    const track = ref.current;
    if (!track) return;
    const seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive([...track.children].indexOf(e.target));
      },
      { root: track, threshold: 0.6 },
    );
    for (const child of track.children) seen.observe(child);
    return () => seen.disconnect();
  }, [length]);
  const go = useCallback((i: number) => {
    const track = ref.current;
    const slide = track?.children[i];
    if (!track || !(slide instanceof HTMLElement)) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const by = slide.getBoundingClientRect().left - track.getBoundingClientRect().left;
    track.scrollBy({ left: by, behavior: still ? "instant" : "smooth" });
  }, []);
  return { ref, active, go };
}
