// =====================================================================
// Share pictures: turning an upload into the light JPEG a link preview shows
// =====================================================================
// Server-only half of lib/share-picture.ts (sharp is a native module).
// =====================================================================

import { NextResponse } from "next/server";
import sharp from "sharp";
import { storagePictureUrl } from "./share-picture";

/** The heaviest picture we hand out: half of WhatsApp's 600 KB limit. */
export const SHARE_PICTURE_MAX_BYTES = 300 * 1024;

/** Longest side and JPEG quality, best first; the first that fits is used. */
const STEPS: readonly { side: number; quality: number }[] = [
  { side: 1200, quality: 82 },
  { side: 1200, quality: 70 },
  { side: 1000, quality: 65 },
  { side: 800, quality: 60 },
];

/** Uploads larger than this are passed on untouched, not read into memory. */
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
const MAX_SOURCE_PIXELS = 60_000_000;
const FETCH_TIMEOUT_MS = 8_000;

/** Photo formats only: an SVG is a document, and rendering one is not our job. */
const PHOTO_TYPES: ReadonlySet<string> = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

/** The picture as a JPEG light enough for every link preview. */
export async function lightJpeg(source: Uint8Array): Promise<Buffer> {
  let out: Buffer = Buffer.alloc(0);
  for (const { side, quality } of STEPS) {
    out = await sharp(source, { limitInputPixels: MAX_SOURCE_PIXELS })
      .rotate() // a phone photo's own orientation, which the JPEG then drops
      .resize({ width: side, height: side, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" }) // JPEG has no transparency; the default is black
      .jpeg({ quality, mozjpeg: true })
      .toBuffer();
    if (out.length <= SHARE_PICTURE_MAX_BYTES) break;
  }
  return out;
}

/** The bytes of an upload `storagePictureUrl` passed; throws when it is no photo. */
export async function readUpload(url: string): Promise<Uint8Array> {
  const res = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`storage answered ${res.status}`);
  const type = res.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
  if (!PHOTO_TYPES.has(type)) throw new Error(`not a photo: ${type || "no type"}`);
  if (Number(res.headers.get("content-length") ?? 0) > MAX_SOURCE_BYTES) {
    throw new Error("upload too large");
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > MAX_SOURCE_BYTES) throw new Error("upload too large");
  return bytes;
}

/** An address that names no picture this store shows today. */
export function sharePictureNotFound(): NextResponse {
  return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
}

/** A finished share picture. Its address changes with it, so the answer never
 *  does. The merchant's draft view is theirs alone and never shared. */
export function jpegResponse(jpeg: Buffer, opts: { draftView: boolean }): NextResponse {
  return new NextResponse(new Uint8Array(jpeg), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": String(jpeg.length),
      "Cache-Control": opts.draftView
        ? "private, no-store"
        : "public, max-age=2592000, s-maxage=2592000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * The answer for one share picture. When the upload cannot be made lighter
 * (storage is slow, the file is damaged or not a photo) the reader is sent to
 * the upload itself, which is what a share card pointed at before this route
 * existed; that answer is not cached, so the next ask tries again.
 */
export async function sharePictureResponse(
  source: string,
  opts: { draftView: boolean },
): Promise<NextResponse> {
  const url = storagePictureUrl(source);
  if (!url) return sharePictureNotFound();
  try {
    const jpeg = await lightJpeg(await readUpload(url));
    return jpegResponse(jpeg, opts);
  } catch (error) {
    console.error("[share-picture] sending the upload as it is:", error);
    return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "no-store" } });
  }
}
