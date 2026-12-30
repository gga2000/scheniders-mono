"use client";

// The header's cart badge pops briefly when the shopper adds something.
// A rise in the count is an add only when the cart had already loaded at
// the count before it: the persisted cart arriving after mount (CartHydrator)
// and a header remounting on navigation are not adds, so neither pops.
// Any later change settles a pop at once (the cleanup): a fall — a direct
// order retiring the line — leaves it settled, and another add re-pops it
// for a full CART_BUMP_MS.
// When a copy of the photo is on its way to the cart (cart-flight), the badge
// pops as it lands.

import { useEffect, useRef, useState } from "react";
import { useCart } from "./cart-store";

/** How long the badge stays popped. */
export const CART_BUMP_MS = 300;

/** When the last flight lands (performance.now()). Here, not in cart-flight, so the header does not load the flight.
 *  `answered` is a scene on the page that shows an add in its own way: while it says yes for a product, no copy flies. */
export const cartFlight: { landsAt: number; answered: ((productId: string) => boolean) | null } = { landsAt: 0, answered: null };

/** The number for a badge that counts a piece as its photo lands: what is still
 *  in the air is not in the bag to the eye. The cart holds it from the tap. */
export function useLandedCount(): number {
  const count = useCart((s) => s.getItemCount());
  const [landed, setLanded] = useState(count);
  useEffect(() => {
    const wait = cartFlight.landsAt - performance.now();
    if (wait <= 0) {
      setLanded(count);
      return;
    }
    const land = setTimeout(() => setLanded(count), wait);
    return () => clearTimeout(land);
  }, [count]);
  return Math.min(count, landed);
}

export function useCartBump(): boolean {
  const count = useCart((s) => s.getItemCount());
  const [bumped, setBumped] = useState(false);
  const prev = useRef({ count, loaded: useCart.persist.hasHydrated() });
  useEffect(() => {
    const was = prev.current;
    prev.current = { count, loaded: useCart.persist.hasHydrated() };
    if (!was.loaded || count <= was.count) return;
    const wait = Math.max(0, cartFlight.landsAt - performance.now());
    if (wait === 0) setBumped(true);
    const pop = wait === 0 ? undefined : setTimeout(() => setBumped(true), wait);
    const settle = setTimeout(() => setBumped(false), wait + CART_BUMP_MS);
    return () => {
      clearTimeout(pop);
      clearTimeout(settle);
      setBumped(false);
    };
  }, [count]);
  return bumped;
}
