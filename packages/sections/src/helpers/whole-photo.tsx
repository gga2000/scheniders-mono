"use client";

// A whole photo in a box of another shape. Nothing is cut off (or no more than
// the caller allows), and there are no bars beside it: what stands at the
// photo's two free edges (a white ground, a table, a wall) carries on to the
// edges of the box, out of focus, as if the photo had been taken for it. For
// photos a shop took itself, in every shape and with a ground of their own.
//
// It goes in a `relative` box, like a `fill` image, and is cut at its edges:
// a photo that may lose a little is drawn larger than the box.

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { isOptimizableImageHost } from "./image";
import { cn } from "./utils";

/** A photo this close to the box's shape covers it: what is cut is a sliver. */
const NEAR = 0.06;
/** The part of the photo that melts, at each of its two free edges. */
const MELT = 0.1;
/** The part of the photo, at its very edge, that carries on. */
const EDGE = 0.05;
/** How finely an edge is read. */
const READ = 48;
/** The few shades it is then mixed into: a table and the wall behind it, out of focus. With more, each line that runs off the photo went on across the side as a stripe. */
const SHADES = 8;
/** A ground is plain when its edges, read this finely, are one colour: so close to it, but for a stray cable. */
const GRAIN = 32;
const CLOSE = 24;
const STRAYS = 0.08;
/** Nearly white, of 255, and how much of a photo's rim must be for the whole of it to shine. */
const WHITE = 200;
const SHINES = 0.7;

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

/** How much may be cut off in this frame. A look's wall says it for its large tiles (`--photo-crop`): a card does not know which one it is. */
const cropIn = (frame: Element, crop = 0): number => Number(getComputedStyle(frame).getPropertyValue("--photo-crop")) || crop;

/** What a photo leaves free in its box, from the two shapes (width over height), once all that may be cut is cut; null when it fills the box. */
export function freeEdges(photo: number, box: number, crop = 0): FreeEdges | null {
  const share = photo > box ? box / photo : photo / box;
  const zoom = zoomFor(crop);
  if (!(share * zoom < 1 - NEAR)) return null;
  return { axis: photo > box ? "y" : "x", bar: (1 - share * zoom) / 2, melt: share * zoom * MELT, zoom };
}

const pc = (share: number) => `${Math.round(share * 1000) / 10}%`;

/** How far a photo has come up out of its ground, over the width it melts in: slow, quick, slow, so neither end draws a line. */
const RISE = [0, 0.16, 0.5, 0.84, 1];

export function meltMask({ axis, bar, melt, zoom }: FreeEdges): string {
  // The mask grows with the photo, so its stops are where they were before.
  const at = (share: number) => pc(0.5 - (0.5 - share) / zoom);
  const start = RISE.map((ink, i) => [ink, bar + (melt * i) / (RISE.length - 1)] as const);
  const end = start.map(([ink, share]) => [ink, 1 - share] as const).reverse();
  return `linear-gradient(${axis === "y" ? "to bottom" : "to right"},${[...start, ...end].map(([ink, share]) => `rgb(0 0 0/${ink}) ${at(share)}`).join(",")})`;
}

/** Spreads one end of the photo over the side it leaves free: the photo is drawn so large that only its edge lands on the canvas. */
function spreadEdge(canvas: HTMLCanvasElement, img: HTMLImageElement, { axis, zoom }: FreeEdges, end: "start" | "end"): void {
  const mixed = document.createElement("canvas");
  mixed.width = axis === "y" ? SHADES : 1;
  mixed.height = axis === "y" ? 1 : SHADES;
  const pen = canvas.getContext("2d");
  const mix = mixed.getContext("2d");
  if (!pen || !mix) return;
  pen.imageSmoothingQuality = mix.imageSmoothingQuality = "high";
  const length = 1 / EDGE;
  const at = end === "start" ? 0 : 1 - length;
  const across = READ * zoom;
  const from = (READ - across) / 2;
  if (axis === "y") pen.drawImage(img, from, at, across, length);
  else pen.drawImage(img, at, from, length, across);
  mix.drawImage(canvas, 0, 0, mixed.width, mixed.height);
  pen.clearRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(mixed, 0, 0, canvas.width, canvas.height);
}

/** Whether these pixels (red, green, blue, alpha, one after another) are all about one colour. */
export function isPlain(pixels: ArrayLike<number>): boolean {
  const channels = [0, 1, 2, 3].map((c) => Array.from({ length: pixels.length / 4 }, (_, i) => pixels[i * 4 + c] ?? 0));
  const middle = channels.map((values) => [...values].sort((a, b) => a - b)[values.length >> 1] ?? 0);
  const count = pixels.length / 4;
  let strays = 0;
  for (let i = 0; i < count; i++) if (channels.some((values, c) => Math.abs((values[i] ?? 0) - (middle[c] ?? 0)) > CLOSE)) strays++;
  return strays <= count * STRAYS;
}

/** Whether these pixels, a photo's rim, are nearly white: in a dark room such a photo is a lamp. */
export function isBright(pixels: ArrayLike<number>): boolean {
  const count = pixels.length / 4;
  let white = 0;
  for (let i = 0; i < count; i++) if ([0, 1, 2, 3].every((c) => (pixels[i * 4 + c] ?? 0) > WHITE)) white++;
  return count > 0 && white >= count * SHINES;
}

/** A loaded photo drawn on a square of `grain` pixels, to read its colours from; null when they cannot be read. */
export function readPhoto(img: HTMLImageElement, grain: number): CanvasRenderingContext2D | null {
  // Those of a photo from another address cannot.
  if (new URL(img.currentSrc, location.href).origin !== location.origin) return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = grain;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) return null;
  pen.imageSmoothingQuality = "high";
  pen.drawImage(img, 0, 0, grain, grain);
  return pen;
}

/** Whether a photo was taken on a plain ground, read at its two free edges. */
function hasPlainGround(img: HTMLImageElement, axis: FreeEdges["axis"]): boolean {
  const pen = readPhoto(img, GRAIN);
  if (!pen) return false;
  const edge = (at: number) => (axis === "x" ? pen.getImageData(at, 0, 1, GRAIN) : pen.getImageData(0, at, GRAIN, 1)).data;
  return isPlain([...edge(0), ...edge(GRAIN - 1)]);
}

/** A photo's rim, all round; nothing when it cannot be read. */
function rimOf(img: HTMLImageElement): number[] {
  const pen = readPhoto(img, GRAIN);
  if (!pen) return [];
  const last = GRAIN - 1;
  return [pen.getImageData(0, 0, GRAIN, 1), pen.getImageData(0, last, GRAIN, 1), pen.getImageData(0, 0, 1, GRAIN), pen.getImageData(last, 0, 1, GRAIN)].flatMap(({ data }) => [...data]);
}

/** Whether a dark look wants to know if the photo in this frame shines (`--asks-bright`): one more reading, for that look alone. */
const asksBright = (frame: Element): boolean => getComputedStyle(frame).getPropertyValue("--asks-bright").trim() === "1";

interface WholePhotoProps {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  /** How much of the photo may be cut off for it to stand larger in the box; left out, it shows whole. One taken on a plain ground always does: its sides carry on unseen. */
  crop?: number;
  className?: string;
  /** Told once the photo has come and stands as it will. */
  onReady?: () => void;
  /** Laid over the photo, exactly as large as it stands: a look may give it a shape of its own. */
  children?: ReactNode;
}

export function WholePhoto(props: WholePhotoProps) {
  // Another photo is measured, and its edges read, from the start.
  return <Photo key={props.src} {...props} />;
}

function Photo({ src, alt, sizes, priority = false, crop, className, onReady, children }: WholePhotoProps) {
  // Undefined until the photo is measured: it shows whole from the start, and what surrounds it fades in.
  const [free, setFree] = useState<FreeEdges | null>();
  const frame = useRef<HTMLSpanElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const plain = useRef<Partial<Record<FreeEdges["axis"], boolean>>>({});
  const bright = useRef<boolean>(undefined);
  const measure = useCallback(() => {
    const box = frame.current;
    const img = photo.current;
    // A photo knows its shape before all of it has come, but its edges cannot be read until then.
    if (!box || !img?.complete || !(img.naturalHeight > 0 && box.clientHeight > 0)) return;
    const shape = img.naturalWidth / img.naturalHeight;
    const around = (el: Element, most = 0) => freeEdges(shape, el.clientWidth / el.clientHeight, most);
    // Asked of the box: a look may give the frame the photo's own shape (`keepsShape` in looks/t2/page-skin).
    const whole = around(box.offsetParent ?? box);
    const isOnPlain = whole !== null && (plain.current[whole.axis] ??= hasPlainGround(img, whole.axis));
    // The frame takes it from here, or a part of the look round it that takes the photo's shape too (`data-takes-shape`).
    // Told by hand and not with the next drawing, so that what is measured below is the frame the photo ends up in.
    box.dataset.ground = isOnPlain ? "plain" : "own";
    (box.closest<HTMLElement>("[data-takes-shape]") ?? box).style.setProperty("--photo-shape", String(shape));
    if (asksBright(box)) box.toggleAttribute("data-bright", (bright.current ??= isBright(rimOf(img))));
    const next = around(box, isOnPlain ? 0 : cropIn(box, crop));
    setFree((was) => (was && next && was.axis === next.axis && was.bar === next.bar ? was : next));
  }, [crop]);

  useEffect(() => {
    const box = frame.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    // Measures at once (a photo that came before this code did fires no load event any more), and again when the frame
    // takes another shape on another screen.
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
  }, [measure]);

  const measured = free !== undefined;
  useEffect(() => {
    if (measured) onReady?.();
  }, [measured, onReady]);

  // Until it is measured the photo stands as large as it most likely will.
  const scale = free ? free.zoom : free === undefined && crop ? `calc(1/(1 - var(--photo-crop,${crop})))` : 1;

  return (
    <span ref={frame} data-photo-frame="" className="absolute inset-0 overflow-hidden">
      {free &&
        (["start", "end"] as const).map((end) => (
          <canvas
            key={`${free.axis}-${end}`}
            ref={(canvas) => {
              if (canvas && photo.current) spreadEdge(canvas, photo.current, free, end);
            }}
            aria-hidden="true"
            width={free.axis === "y" ? READ : 1}
            height={free.axis === "y" ? 1 : READ}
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
        className={cn("transition-transform duration-500 motion-reduce:transition-none", free === null ? "object-cover" : "object-contain", className)}
        style={{
          ...(free ? { maskImage: meltMask(free), WebkitMaskImage: meltMask(free) } : {}),
          ...(scale !== 1 ? { transform: `scale(${scale})` } : {}),
        }}
      />
      {children}
    </span>
  );
}
