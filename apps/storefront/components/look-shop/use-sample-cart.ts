"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import type { CartItem } from "@scheniders/shared";
import { useCart } from "@/lib/cart-store";

/** Whether the cart page of this visit has been looked after already. */
const CART_SEEN_KEY = "schn:look-shop-cart";

/** A visitor who jumps to the cart or the order form of a shop that is only
 *  being looked at finds something in it, once: after their pretend order it
 *  is empty, as a shopper's would be. */
export function useSampleCart(sample: CartItem[]): void {
  const pathname = usePathname();
  const wantsCart = /\/(?:cart|checkout)$/.test(pathname);
  useEffect(() => {
    if (!wantsCart || sample.length === 0) return;
    let left = false;
    void Promise.resolve(useCart.persist.rehydrate()).then(() => {
      if (left || sessionStorage.getItem(CART_SEEN_KEY)) return;
      sessionStorage.setItem(CART_SEEN_KEY, "1");
      if (useCart.getState().items.length === 0) useCart.setState({ items: sample });
    });
    return () => {
      left = true;
    };
  }, [wantsCart, sample]);
}
