// A product's photos in the order a shopper sees them: the main one, then the
// rest of its gallery, none twice.

import type { Product } from "../../types";

export function productPhotos(p: Product): string[] {
  return [...new Set([p.image_url, ...(p.images ?? []), ...(p.gallery_urls ?? [])].filter((u): u is string => Boolean(u?.trim())))];
}

/** The photo after the main one: the piece being worn, or its other side. */
export const secondPhoto = (p: Product): string | undefined => productPhotos(p)[1];
