"use client";

// A shop's photo in a frame exactly as wide and as high as the piece on it.
// One taken in a room covers the frame: the piece stands in the middle of its
// photo, so what is cut off is the room beside it. One on a plain ground is
// drawn so large that the piece itself fills the frame, and not the air round
// it. A photo with nothing behind the piece stands there without a frame
// (css.ts, .en-panel).

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import { isOptimizableImageHost } from "../../../helpers/image";
import { isPlain, readPhoto } from "../../../helpers/whole-photo";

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

export function PiecePhoto(props: { src: string; shape: number; sizes: string }) {
  // Another photo is read from the start.
  return <Photo key={props.src} {...props} />;
}

function Photo({ src, shape, sizes }: { src: string; shape: number; sizes: string }) {
  const photo = useRef<HTMLImageElement>(null);
  const [found, setFound] = useState<(Found & { photo: number }) | null>(null);
  const read = useCallback(() => {
    const img = photo.current;
    if (!img?.complete || !img.naturalHeight) return;
    const pixels = readPhoto(img, GRAIN)?.getImageData(0, 0, GRAIN, GRAIN).data;
    const piece = pixels && findPiece(pixels, GRAIN);
    if (piece) setFound({ ...piece, photo: img.naturalWidth / img.naturalHeight });
  }, []);
  // A photo that came before this code did fires no load event any more.
  useEffect(read, [read]);
  const cut = found !== null && found.ground === null;
  return (
    <span data-piece-photo={cut ? "cut" : ""} className="absolute inset-0" style={found?.ground ? { backgroundColor: found.ground } : undefined}>
      <span className="absolute inset-0" style={found ? { inset: "auto", ...layPhoto(found, found.photo, shape) } : undefined}>
        <Image ref={photo} onLoad={read} src={src} alt="" fill sizes={sizes} unoptimized={!isOptimizableImageHost(src)} className="object-cover" />
      </span>
    </span>
  );
}
