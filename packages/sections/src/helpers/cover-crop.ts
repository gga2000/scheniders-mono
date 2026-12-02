"use client";

// =====================================================================
// cover-crop — the merchant's dots on a photo that covers its box
// =====================================================================
// A look photo fills a box of its own shape (object-fit: cover): a 4:5
// card, a phone-tall or screen-wide room. When the photo's shape differs,
// part of it is cut, and a dot placed by the photo's own left and top
// (percent of the photo, as the merchant set it) no longer sits on its
// piece if it is placed by the box's. This works out where the photo is
// cut, keeping every dot in view when the box can hold them all (else as
// many as it can), and where each dot then lands in the box. Each dot
// keeps its whole tap target inside the box when there is room, else its
// whole disc, else its centre. Without a dot the photo is cut evenly, as
// object-fit: cover does.
// =====================================================================

import { useCallback, useEffect, useMemo, useRef, useState, type SyntheticEvent } from "react";

export interface Size {
  width: number;
  height: number;
}

export interface CoverCrop {
  /** The photo's CSS object-position. */
  objectPosition: string;
  /** Each point in percent of the box, or null when the cut leaves it out. */
  points: Array<{ x: number; y: number } | null>;
}

/** Room kept between a dot and the box's edge, px (half a 44px target). */
const EDGE = 22;
/** The least room that still shows a dot's disc whole (18px on the room, 16px on the look). */
const DOT = 12;

/**
 * One axis: how much of the scaled photo is cut before the box starts
 * (`cut`, px) and where each point lands in the box (px).
 */
function axis(points: number[], photo: number, box: number): { cut: number; at: number[] } {
  const over = Math.max(0, photo - box);
  const cut = over > 0 && points.length > 0 ? cutAround(points, over, box) : over / 2;
  return { cut, at: points.map((p) => p - cut) };
}

/** The cut nearest the middle that keeps every point in the box: EDGE inside it if it can, else DOT, else just inside. */
function cutAround(points: number[], over: number, box: number): number {
  const lo = Math.min(...points);
  const hi = Math.max(...points);
  for (const edge of [EDGE, DOT, 0]) {
    const from = Math.max(0, hi + edge - box);
    const to = Math.min(over, lo - edge);
    if (from <= to) return Math.min(Math.max(over / 2, from), to);
  }
  // The points spread wider than the box: the window that holds the most
  // of them (starting at one, or ending at one), nearest the middle.
  const clamp = (n: number) => Math.min(Math.max(n, 0), over);
  const inView = (cut: number) => points.filter((p) => p >= cut && p <= cut + box).length;
  let best = clamp(lo - EDGE);
  for (const p of points) {
    for (const cut of [clamp(p - EDGE), clamp(p + EDGE - box)]) {
      const better = inView(cut) - inView(best) || Math.abs(best - over / 2) - Math.abs(cut - over / 2);
      if (better > 0) best = cut;
    }
  }
  return best;
}

/**
 * Where a photo of `photo` px, covering a box of `box` px, is cut and where
 * its points (percent of the photo) land, in percent of the box. A point
 * the cut leaves out is null, so no dot points at nothing.
 */
export function coverCrop(photo: Size, box: Size, points: ReadonlyArray<{ x: number; y: number }>): CoverCrop {
  if (photo.width <= 0 || photo.height <= 0 || box.width <= 0 || box.height <= 0) {
    return { objectPosition: "50% 50%", points: points.map((p) => ({ x: p.x, y: p.y })) };
  }
  const scale = Math.max(box.width / photo.width, box.height / photo.height);
  const w = photo.width * scale;
  const h = photo.height * scale;
  const x = axis(points.map((p) => (p.x / 100) * w), w, box.width);
  const y = axis(points.map((p) => (p.y / 100) * h), h, box.height);
  // object-position p% puts the photo's p% on the box's p%: the cut is p% of the overflow.
  const pos = (cut: number, over: number) => (over > 0 ? Math.round((cut / over) * 10000) / 100 : 50);
  return {
    objectPosition: `${pos(x.cut, w - box.width)}% ${pos(y.cut, h - box.height)}%`,
    points: points.map((_, i) => {
      const px = x.at[i] ?? -1;
      const py = y.at[i] ?? -1;
      if (px < 0 || px > box.width || py < 0 || py > box.height) return null;
      return { x: Math.round((px / box.width) * 10000) / 100, y: Math.round((py / box.height) * 10000) / 100 };
    }),
  };
}

/**
 * The browser side: measures the box and reads the photo's own size once
 * it loads. `crop` stays null until both are known, so the dots wait
 * (hidden) instead of jumping from the box's percent to the photo's.
 */
export function useCoverCrop(points: ReadonlyArray<{ x: number; y: number }>) {
  const box = useRef<HTMLDivElement | null>(null);
  const [boxSize, setBoxSize] = useState<Size | null>(null);
  const [photo, setPhoto] = useState<Size | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setBoxSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const onPhotoLoad = useCallback((event: SyntheticEvent<HTMLImageElement>) => {
    const img = event.currentTarget;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) setPhoto({ width: img.naturalWidth, height: img.naturalHeight });
  }, []);

  const crop = useMemo(() => (photo && boxSize ? coverCrop(photo, boxSize, points) : null), [photo, boxSize, points]);
  return { box, onPhotoLoad, crop };
}
