"use client";

// A whole photo in a box of another shape. Nothing is cut off, and there are
// no bars beside it: what stands at the photo's two free edges (a white
// ground, a table, a wall) carries on to the edges of the box, as if the photo
// had been taken for it. For photos a shop took itself, which come in every
// shape and with a ground of their own.
//
// It goes in a `relative overflow-hidden` box, like a `fill` image.

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { isOptimizableImageHost } from "./image";
import { cn } from "./utils";

/** A photo this close to the box's shape covers it: what is cut is a sliver. */
const NEAR = 0.06;
/** The part of the photo that melts, at each of its two free edges. */
const MELT = 0.05;
/** The part of the photo, at its very edge, that carries on. */
const EDGE = 0.02;
/** How many shades are kept along an edge: enough for the line of a table, too few to repeat a pattern. */
const SHADES = 48;

export interface FreeEdges {
  /** "x": the box is free at the photo's two sides; "y": above and below it. */
  axis: "x" | "y";
  /** How much of the box is free at each end, and how much more of it the photo melts over. */
  bar: number;
  melt: number;
}

/** What a photo leaves free in its box, from the two shapes (width over height); null when it fills the box. */
export function freeEdges(photo: number, box: number, near = NEAR): FreeEdges | null {
  const share = photo > box ? box / photo : photo / box;
  if (!(share < 1 - near)) return null;
  return { axis: photo > box ? "y" : "x", bar: (1 - share) / 2, melt: share * MELT };
}

const pc = (share: number) => `${Math.round(share * 1000) / 10}%`;

export function meltMask({ axis, bar, melt }: FreeEdges): string {
  return `linear-gradient(${axis === "y" ? "to bottom" : "to right"},transparent ${pc(bar)},#000 ${pc(bar + melt)},#000 ${pc(1 - bar - melt)},transparent ${pc(1 - bar)})`;
}

/** Keeps the shades at one end of the photo: the whole photo is drawn so large that only its edge lands on the canvas. */
function readEdge(canvas: HTMLCanvasElement, img: HTMLImageElement, axis: "x" | "y", end: "start" | "end"): void {
  const pen = canvas.getContext("2d");
  if (!pen) return;
  const length = 1 / EDGE;
  const at = end === "start" ? 0 : 1 - length;
  pen.imageSmoothingQuality = "high";
  if (axis === "y") pen.drawImage(img, 0, at, SHADES, length);
  else pen.drawImage(img, at, 0, length, SHADES);
}

interface WholePhotoProps {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  /** How much of the photo may be cut off for it to fill the box; past that it shows whole. */
  near?: number;
  className?: string;
}

export function WholePhoto(props: WholePhotoProps) {
  // Another photo is measured, and its edges read, from the start.
  return <Photo key={props.src} {...props} />;
}

function Photo({ src, alt, sizes, priority = false, near, className }: WholePhotoProps) {
  // Undefined until the photo is measured: it shows whole from the start, and what surrounds it fades in.
  const [free, setFree] = useState<FreeEdges | null>();
  const photo = useRef<HTMLImageElement>(null);
  const measure = useCallback(() => {
    const img = photo.current;
    if (!img || !(img.naturalHeight > 0 && img.clientHeight > 0)) return;
    const next = freeEdges(img.naturalWidth / img.naturalHeight, img.clientWidth / img.clientHeight, near);
    setFree((was) => (was && next && was.axis === next.axis && was.bar === next.bar ? was : next));
  }, [near]);

  useEffect(() => {
    const img = photo.current;
    if (!img || typeof ResizeObserver === "undefined") return;
    // Measures at once (a photo that came before this code did fires no load event any more), and again when the box
    // takes another shape on another screen.
    const box = new ResizeObserver(measure);
    box.observe(img);
    return () => box.disconnect();
  }, [measure]);

  return (
    <>
      {free &&
        (["start", "end"] as const).map((end) => (
          <canvas
            key={`${free.axis}-${end}`}
            ref={(canvas) => {
              if (canvas && photo.current) readEdge(canvas, photo.current, free.axis, end);
            }}
            aria-hidden="true"
            width={free.axis === "y" ? SHADES : 1}
            height={free.axis === "y" ? 1 : SHADES}
            className="absolute transition-opacity duration-300 starting:opacity-0 motion-reduce:transition-none"
            style={
              free.axis === "y"
                ? { left: 0, width: "100%", height: pc(free.bar + free.melt), [end === "start" ? "top" : "bottom"]: 0 }
                : { top: 0, height: "100%", width: pc(free.bar + free.melt), [end === "start" ? "left" : "right"]: 0 }
            }
          />
        ))}
      <Image
        ref={photo}
        onLoad={measure}
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        unoptimized={!isOptimizableImageHost(src)}
        className={cn(free === null ? "object-cover" : "object-contain", className)}
        style={free ? { maskImage: meltMask(free), WebkitMaskImage: meltMask(free) } : undefined}
      />
    </>
  );
}
