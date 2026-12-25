"use client";

import { useEffect } from "react";
import { followGroupTabs, loadSavedGroup } from "@scheniders/sections/group-basket/store";
import { followOtherTabs, loadSavedCart } from "@/lib/cart-store";

/**
 * The cart store is persisted with `skipHydration`, so it starts empty on both
 * the server and the first client render (no hydration mismatch in cart-derived
 * sections). This component triggers the one-time rehydrate from localStorage
 * after mount, populating the cart post-hydration, and follows the store's other tabs.
 * The shared basket this phone may be in is read the same way (group-basket/store.ts).
 *
 * It also starts the added product's flight into the cart, once the page is idle:
 * the first view never carries it.
 *
 * Mounted once in the storefront layout so it runs on every page — V2 and the
 * legacy template fallback alike.
 */
export function CartHydrator() {
  useEffect(() => {
    loadSavedCart();
    loadSavedGroup();
    const stops = [followOtherTabs(), followGroupTabs()];
    return () => stops.forEach((stop) => stop());
  }, []);
  useEffect(() => {
    let stop: (() => void) | undefined;
    let gone = false;
    const start = () =>
      void import("@scheniders/sections/helpers/cart-flight").then(({ watchCartAdds }) => {
        if (!gone) stop = watchCartAdds();
      });
    // Safari has no requestIdleCallback.
    const idle = typeof window.requestIdleCallback === "function";
    const waiting = idle ? window.requestIdleCallback(start, { timeout: 4000 }) : window.setTimeout(start, 1500);
    return () => {
      gone = true;
      if (idle) window.cancelIdleCallback(waiting);
      else clearTimeout(waiting);
      stop?.();
    };
  }, []);
  return null;
}
