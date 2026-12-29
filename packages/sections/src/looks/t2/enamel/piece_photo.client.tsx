"use client";

// A shop's photo in a frame exactly as wide and as high as the piece on it.
// One taken in a room covers the frame: the piece stands in the middle of its
// photo, so what is cut off is the room beside it. One on a plain ground is
// drawn so large that the piece itself fills the frame, and not the air round
// it. A machine that stands on the floor is a box: its front is found in the
// photo of the room, set upright and cut out of it. That one, and a photo with
// nothing behind the piece, stand there without a frame (css.ts, .en-panel).

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import { isOptimizableImageHost } from "../../../helpers/image";
import { cn } from "../../../helpers/utils";
import { isPlain, readPhoto } from "../../../helpers/whole-photo";
import { findFront, findShoulders, type Front, type Shoulder } from "./find_front";
import { TALL_FROM_CM } from "./room";

/** How finely the photo is read, and how far from the ground's colour the piece begins. */
const GRAIN = 96;
const APART = 14;
/** Fewer than this many of them in a row are a speck. */
const SPECK = 2;

/** Where the piece stands in its photo, in parts of the photo, and the colour behind it (null: nothing). */
export interface Found {
  left: number;
  top: number;
  width: number;
  height: number;
  ground: string | null;
}

/** Finds the piece in a photo taken on a plain ground, from its pixels (red, green, blue, alpha), `side` to a row; null in any other photo. */
export function findPiece(pixels: ArrayLike<number>, side: number): Found | null {
  const at = (x: number, y: number) => [0, 1, 2, 3].map((c) => pixels[(y * side + x) * 4 + c] ?? 0);
  const all = Array.from({ length: side }, (_, i) => i);
  const end = side - 1;
  const edges = all.flatMap((i) => [at(i, 0), at(i, end), at(0, i), at(end, i)]);
  if (!isPlain(edges.flat())) return null;
  const ground = [0, 1, 2, 3].map((c) => edges.map((colour) => colour[c] ?? 0).sort((a, b) => a - b)[edges.length >> 1] ?? 0);
  const isPiece = (x: number, y: number) => at(x, y).some((v, c) => Math.abs(v - (ground[c] ?? 0)) > APART);
  const columns = all.filter((x) => all.filter((y) => isPiece(x, y)).length >= SPECK);
  const rows = all.filter((y) => all.filter((x) => isPiece(x, y)).length >= SPECK);
  const [left, right, top, bottom] = [columns[0], columns.at(-1), rows[0], rows.at(-1)];
  if (left === undefined || right === undefined || top === undefined || bottom === undefined) return null;
  return {
    left: left / side,
    top: top / side,
    width: (right - left + 1) / side,
    height: (bottom - top + 1) / side,
    ground: (ground[3] ?? 0) < 128 ? null : `rgb(${ground.slice(0, 3).join(" ")})`,
  };
}

const pc = (share: number) => `${Math.round(share * 10_000) / 100}%`;

/** Lays a photo so that the piece on it fills the frame and stands on its floor. Both shapes are width over height. */
export function layPhoto(piece: Found, photo: number, frame: number): CSSProperties {
  // The photo's width in widths of the frame, and its height in heights of it.
  const width = Math.min(1 / piece.width, photo / (piece.height * frame));
  const height = (width * frame) / photo;
  return {
    left: pc(0.5 - (piece.left + piece.width / 2) * width),
    top: pc(1 - (piece.top + piece.height) * height),
    width: pc(width),
    height: pc(height),
  };
}

/** How large the photo is drawn, in widths and heights of the frame, so that the front in it is about as large as the frame. */
function sizeOf(front: Front): { width: number; height: number } {
  const [xs, ys] = [front.map(([x]) => x), front.map(([, y]) => y)];
  return { width: 1 / (Math.max(...xs) - Math.min(...xs)), height: 1 / (Math.max(...ys) - Math.min(...ys)) };
}

/** A hair inside the edges that were found, so that nothing of the room is left round the machine. */
const INSIDE = 0.003;

/**
 * The camera stood above or beside the machine, so its front leans in the
 * photo. This sets it upright: the four corners of the front, in a photo drawn
 * `sizeOf` the front, come to lie on the four corners of a frame of `width` by
 * `height` pixels.
 */
export function setUpright(front: Front, width: number, height: number): string {
  const size = sizeOf(front);
  const corners = front.map(([x, y], i) => [(x + (i === 0 || i === 3 ? INSIDE : -INSIDE)) * size.width * width, (y + (i < 2 ? INSIDE : -INSIDE)) * size.height * height] as const);
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corners as [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]];
  // The projection that lays a square on the front (Heckbert, 1989)…
  const [ax, ay, bx, by] = [x1 - x2, y1 - y2, x3 - x2, y3 - y2];
  const [sx, sy] = [x0 - x1 + x2 - x3, y0 - y1 + y2 - y3];
  const over = ax * by - bx * ay;
  const [g, h] = [(sx * by - bx * sy) / over, (ax * sy - sx * ay) / over];
  const [a, b, c] = [x1 - x0 + g * x1, x3 - x0 + h * x3, x0];
  const [d, e, f] = [y1 - y0 + g * y1, y3 - y0 + h * y3, y0];
  // …and back: the front on the square, and that as large as the frame.
  const whole = a * e - b * d;
  const n = (v: number, times = 1) => Number(((v / whole) * times).toPrecision(6));
  const across = [n(e - f * h, width), n(c * h - b, width), n(b * f - c * e, width)];
  const down = [n(f * g - d, height), n(a - c * g, height), n(c * d - a * f, height)];
  const deep = [n(d * h - e * g), n(b * g - a * h), 1];
  return `matrix3d(${[0, 1].map((i) => [across[i], down[i], 0, deep[i]].join(",")).join(",")},0,0,1,0,${across[2]},${down[2]},0,1)`;
}

/** Whoever takes the photo looks down on a machine lower than this. */
const LID_SHOWS_CM = 130;

/** Cuts off what is seen of the room beside the lid, a hair inside the lid's own edge. */
export function cutLid(shoulders: readonly [Shoulder, Shoulder]): string | undefined {
  if (shoulders.every(([, down]) => down === 0)) return undefined;
  const inside = ([across, down]: Shoulder): Shoulder => (down ? [across + 2 * INSIDE, down + 2 * INSIDE] : [0, 0]);
  const [[left, leftDown], [right, rightDown]] = [inside(shoulders[0]), inside(shoulders[1])];
  return `polygon(0 ${pc(leftDown)},${pc(left)} 0,${pc(1 - right)} 0,100% ${pc(rightDown)},100% 100%,0 100%)`;
}

interface PiecePhotoProps {
  src: string;
  /** The piece's width over its height. */
  shape: number;
  /** Its height in centimetres. */
  high: number;
  sizes: string;
}

export function PiecePhoto(props: PiecePhotoProps) {
  // Another photo is read from the start.
  return <Photo key={props.src} {...props} />;
}

function Photo({ src, shape, high, sizes }: PiecePhotoProps) {
  const frame = useRef<HTMLSpanElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const [found, setFound] = useState<(Found & { photo: number }) | null>(null);
  const [front, setFront] = useState<Front | null>(null);
  const [lid, setLid] = useState<string>();
  const [upright, setUprightAs] = useState<string>();
  const read = useCallback(() => {
    const img = photo.current;
    if (!img?.complete || !img.naturalHeight) return;
    const readings = new Map<number, Uint8ClampedArray | null>();
    const pixels = (side: number) => {
      const reading = readings.get(side) ?? readPhoto(img, side)?.getImageData(0, 0, side, side).data ?? null;
      readings.set(side, reading);
      return reading;
    };
    const own = img.naturalWidth / img.naturalHeight;
    const rough = pixels(GRAIN);
    const piece = rough && findPiece(rough, GRAIN);
    if (piece) setFound({ ...piece, photo: own });
    else if (high >= TALL_FROM_CM) {
      const its = findFront(pixels, own, shape);
      setFront(its);
      setLid(its && high < LID_SHOWS_CM ? cutLid(findShoulders(pixels, its)) : undefined);
    }
  }, [shape, high]);
  // A photo that came before this code did fires no load event any more.
  useEffect(read, [read]);
  // The frame is as large as the screen makes its centimetres.
  useLayoutEffect(() => {
    const box = frame.current;
    if (!box || !front) return;
    const set = () => setUprightAs(setUpright(front, box.offsetWidth, box.offsetHeight));
    set();
    const watch = new ResizeObserver(set);
    watch.observe(box);
    return () => watch.disconnect();
  }, [front]);
  const size = front && sizeOf(front);
  const place: CSSProperties | undefined = size
    ? { inset: "auto", left: 0, top: 0, width: pc(size.width), height: pc(size.height), transformOrigin: "0 0", transform: upright }
    : found
      ? { inset: "auto", ...layPhoto(found, found.photo, shape) }
      : undefined;
  return (
    <span
      ref={frame}
      data-piece-photo={front || (found && found.ground === null) ? "cut" : ""}
      // The corners of a machine are a little round.
      className={cn("absolute inset-0", front && "overflow-hidden rounded-[calc(var(--cm,4px)*1.2)]")}
      style={found?.ground ? { backgroundColor: found.ground } : { clipPath: lid }}
    >
      <span className="absolute inset-0" style={place}>
        <Image ref={photo} onLoad={read} src={src} alt="" fill sizes={sizes} unoptimized={!isOptimizableImageHost(src)} className={place ? "object-fill" : "object-cover"} />
      </span>
    </span>
  );
}
