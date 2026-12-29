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
 * It also starts the two flights of a product's photo, into the cart and into its
 * page and back, once the page is idle: the first view never carries them.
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
    const stops: (() => void)[] = [];
    let gone = false;
    const start = () => {
      void import("@scheniders/sections/helpers/cart-flight").then(({ watchCartAdds }) => {
        if (!gone) stops.push(watchCartAdds());
      });
      void import("@scheniders/sections/helpers/photo-flight").then(({ watchPhotos }) => {
        if (!gone) stops.push(watchPhotos());
      });
    };
    // Safari has no requestIdleCallback.
    const idle = typeof window.requestIdleCallback === "function";
    const waiting = idle ? window.requestIdleCallback(start, { timeout: 4000 }) : window.setTimeout(start, 1500);
    return () => {
      gone = true;
      if (idle) window.cancelIdleCallback(waiting);
      else clearTimeout(waiting);
      stops.forEach((stop) => stop());
    };
  }, []);
  return null;
}
