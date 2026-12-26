"use client";

import { useState } from "react";
import { useSideReadsHeld } from "@/lib/first-load-hold";
import { useProductsQuery } from "@/hooks/use-products-query";
import { linePhoto, photoIndexOf, type PhotoIndex, type PhotoLine } from "@/lib/orders/line-photo";

const nothing = () => undefined;

/**
 * The photos of the shop's products, for order lines that carry none of their
 * own. They come from the products list the page already holds, so a photo
 * changed on the Products page shows on the cards at once; the list is read
 * here only when a card needs a photo and nothing has read it yet.
 */
export function useProductPhotos(wanted: boolean): PhotoIndex | undefined {
    const held = useSideReadsHeld();
    return useProductsQuery<PhotoIndex | undefined>({ enabled: wanted && !held, select: wanted ? photoIndexOf : nothing }).data;
}

const NONE_FAILED: ReadonlySet<string> = new Set();

/** The photo of one order line, and what to call when its picture does not load: the next one it has is tried. */
export function useLinePhoto(line: PhotoLine | undefined): { src: string | null; onError: () => void } {
    const [failed, setFailed] = useState(NONE_FAILED);
    const photos = useProductPhotos(line !== undefined && !linePhoto(line, undefined, failed));
    const src = line ? linePhoto(line, photos, failed) : null;
    return { src, onError: () => src && setFailed((before) => new Set(before).add(src)) };
}
