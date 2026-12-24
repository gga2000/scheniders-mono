"use client";

import { useEffect, useEffectEvent, useId, useLayoutEffect, useState } from "react";
import { useCartHydrated } from "./cart-store";
import { EARLY_TAP_ATTR, takeEarlyTap } from "./early-form";

/**
 * For an "add to cart" button: spread the result on it, and a tap made before
 * the page's scripts ran (see early-form.ts) runs `add` once the button is
 * alive. It waits for the saved cart, which would otherwise be read back over
 * the line just added.
 */
export function useEarlyTap(add: () => void): { [EARLY_TAP_ATTR]: string } {
  const id = useId();
  const cartReady = useCartHydrated();
  const [waiting, setWaiting] = useState(false);
  const addWaiting = useEffectEvent(() => {
    setWaiting(false);
    add();
  });

  useLayoutEffect(() => {
    if (takeEarlyTap(id)) setWaiting(true);
  }, [id]);

  useEffect(() => {
    if (waiting && cartReady) addWaiting();
  }, [waiting, cartReady]);

  return { [EARLY_TAP_ATTR]: id };
}
