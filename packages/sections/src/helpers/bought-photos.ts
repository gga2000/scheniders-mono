"use client";

// =====================================================================
// The photos of what a page is about
// =====================================================================
// What is in the bag on the cart, in the order on the checkout and on the
// thank-you page. The section knows it, from the bag or from the note the
// checkout leaves; the scene a look puts on these pages only draws it
// (looks/order-pages), so it never reads an order itself.
// =====================================================================

import { createContext, useContext } from "react";
import type { CartItem } from "@scheniders/shared";

export const BoughtPhotos = createContext<readonly string[]>([]);

export const useBoughtPhotos = (): readonly string[] => useContext(BoughtPhotos);

/** Each photo once, in the order of the lines. A line without a photo may carry
 *  an empty address. */
export const photosOf = (lines: readonly Pick<CartItem, "image_url">[]): string[] => [...new Set(lines.flatMap((line) => line.image_url || []))];
