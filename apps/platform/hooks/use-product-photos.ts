"use client";

import { useSideReadsHeld } from "@/lib/first-load-hold";
import { useProductsQuery } from "@/hooks/use-products-query";
import { photoIndexOf, type PhotoIndex } from "@/lib/orders/line-photo";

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
