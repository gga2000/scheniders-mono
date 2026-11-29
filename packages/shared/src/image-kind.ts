/**
 * What an image file really is, by its first bytes, whatever name or type it
 * was sent with. A storage bucket's `allowed_mime_types` only checks the type
 * the uploader declares, so a server that stores a file it was handed checks
 * the bytes here and stores it under the type they show.
 */

export interface ImageKind {
  type: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
  ext: "jpg" | "png" | "webp" | "gif";
}

const starts = (bytes: Uint8Array, at: number, sig: readonly number[]) => sig.every((b, i) => bytes[at + i] === b);

/** The image kind its first bytes say, or null for anything else (a web page, a PDF, an HEIC photo). */
export function imageKind(bytes: Uint8Array): ImageKind | null {
  if (starts(bytes, 0, [0xff, 0xd8, 0xff])) return { type: "image/jpeg", ext: "jpg" };
  if (starts(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { type: "image/png", ext: "png" };
  if (starts(bytes, 0, [0x52, 0x49, 0x46, 0x46]) && starts(bytes, 8, [0x57, 0x45, 0x42, 0x50])) return { type: "image/webp", ext: "webp" };
  if (starts(bytes, 0, [0x47, 0x49, 0x46, 0x38])) return { type: "image/gif", ext: "gif" };
  return null;
}
