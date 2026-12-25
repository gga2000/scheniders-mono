"use client";

import { useEffect } from "react";
import type { CartItem } from "@scheniders/shared";
import { useCart } from "@/lib/cart-store";

/**
 * The cart of one page of the editor's preview: the sample lines the preview
 * route hands it (on its SAMPLE_CART_PAGES, none elsewhere), so the merchant
 * sees the cart and the checkout as a shopper with items would.
 *
 * Every page starts from its own sample. The preview's pages share one bucket
 * (`cartKeyFor`), so a code a settings screen tried, or the section pictures'
 * lines, would otherwise still be on the next page opened in the canvas.
 */
export function PreviewSampleCart({ sample }: { sample: CartItem[] }): null {
  useEffect(() => {
    let cancelled = false;
    // Read what is saved first: the cart reads it before its first change,
    // and would lay it over the sample.
    void Promise.resolve(useCart.persist.rehydrate()).then(() => {
      if (!cancelled) useCart.setState({ items: sample, governorate: null, couponCode: null, coupon: null });
    });
    return () => {
      cancelled = true;
    };
  }, [sample]);
  return null;
}
