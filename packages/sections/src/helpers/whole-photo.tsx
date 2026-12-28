"use client";

// A whole photo in a box of another shape. Nothing is cut off (or no more than
// the caller allows), and there are no bars beside it: what stands at the
// photo's two free edges (a white ground, a table, a wall) carries on to the
// edges of the box, as if the photo had been taken for it. For photos a shop
// took itself, which come in every shape and with a ground of their own.
//
// It goes in a `relative` box, like a `fill` image, and is cut at its edges:
// a photo that may lose a little is drawn larger than the box.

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
  /** How much larger than whole the photo is drawn: 1 when nothing may be cut off. */
  zoom: number;
}

const zoomFor = (crop = 0) => 1 / (1 - crop);

/** What a photo leaves free in its box, from the two shapes (width over height); null when it fills the box. */
export function freeEdges(photo: number, box: number, crop = 0): FreeEdges | null {
  const share = photo > box ? box / photo : photo / box;
  if (!(share < 1 - Math.max(NEAR, crop))) return null;
  const zoom = zoomFor(crop);
  return { axis: photo > box ? "y" : "x", bar: (1 - share * zoom) / 2, melt: share * zoom * MELT, zoom };
}

const pc = (share: number) => `${Math.round(share * 1000) / 10}%`;

export function meltMask({ axis, bar, melt, zoom }: FreeEdges): string {
  // The mask grows with the photo, so its stops are where they were before.
  const at = (share: number) => pc(0.5 - (0.5 - share) / zoom);
  return `linear-gradient(${axis === "y" ? "to bottom" : "to right"},transparent ${at(bar)},#000 ${at(bar + melt)},#000 ${at(1 - bar - melt)},transparent ${at(1 - bar)})`;
}

/** Keeps the shades at one end of the photo: the photo is drawn so large that only its edge lands on the canvas. */
function readEdge(canvas: HTMLCanvasElement, img: HTMLImageElement, { axis, zoom }: FreeEdges, end: "start" | "end"): void {
  const pen = canvas.getContext("2d");
  if (!pen) return;
  const length = 1 / EDGE;
  const at = end === "start" ? 0 : 1 - length;
  const across = SHADES * zoom;
  const from = (SHADES - across) / 2;
  pen.imageSmoothingQuality = "high";
  if (axis === "y") pen.drawImage(img, from, at, across, length);
  else pen.drawImage(img, at, from, length, across);
}

interface WholePhotoProps {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  /** How much of the photo may be cut off for it to stand larger in the box; left out, it shows whole. */
  crop?: number;
  className?: string;
}

export function WholePhoto(props: WholePhotoProps) {
  // Another photo is measured, and its edges read, from the start.
  return <Photo key={props.src} {...props} />;
}

function Photo({ src, alt, sizes, priority = false, crop, className }: WholePhotoProps) {
  // Undefined until the photo is measured: it shows whole from the start, and what surrounds it fades in.
  const [free, setFree] = useState<FreeEdges | null>();
  const photo = useRef<HTMLImageElement>(null);
  const measure = useCallback(() => {
    const img = photo.current;
    // A photo knows its shape before all of it has come, but its edges cannot be read until then.
    if (!img?.complete || !(img.naturalHeight > 0 && img.clientHeight > 0)) return;
    const next = freeEdges(img.naturalWidth / img.naturalHeight, img.clientWidth / img.clientHeight, crop);
    setFree((was) => (was && next && was.axis === next.axis && was.bar === next.bar ? was : next));
  }, [crop]);

  useEffect(() => {
    const img = photo.current;
    if (!img || typeof ResizeObserver === "undefined") return;
    // Measures at once (a photo that came before this code did fires no load event any more), and again when the box
    // takes another shape on another screen.
    const box = new ResizeObserver(measure);
    box.observe(img);
    return () => box.disconnect();
  }, [measure]);

  // Until it is measured the photo stands as large as it most likely will.
  const zoom = free ? free.zoom : free === undefined ? zoomFor(crop) : 1;

  return (
    <span className="absolute inset-0 overflow-hidden">
      {free &&
        (["start", "end"] as const).map((end) => (
          <canvas
            key={`${free.axis}-${end}`}
            ref={(canvas) => {
              if (canvas && photo.current) readEdge(canvas, photo.current, free, end);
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
        style={{
          ...(free ? { maskImage: meltMask(free), WebkitMaskImage: meltMask(free) } : {}),
          ...(zoom > 1 ? { transform: `scale(${zoom})` } : {}),
        }}
      />
    </span>
  );
}
