"use client";

import { pixelContentsFromItems } from "@scheniders/shared";
import { useCart } from "../../../helpers/cart-store";
import { trackPixel } from "../../../helpers/pixels";
import type { ProductTile } from "./product-tile";

export interface Picked {
  item: ProductTile;
  qty: number;
}

/** Puts several products in the cart with one tap, as one AddToCart. */
export function useAddAll(): (picked: Picked[]) => void {
  const addItem = useCart((s) => s.addItem);
  return (picked) => {
    if (picked.length === 0) return;
    for (const { item, qty } of picked) {
      addItem({
        product_id: item.id,
        variant_id: null,
        name: item.name,
        variant_name: null,
        price: item.price,
        quantity: qty,
        image_url: item.image,
        base_price: item.price,
      });
    }
    trackPixel(
      "AddToCart",
      pixelContentsFromItems(picked.map(({ item, qty }) => ({ product_id: item.id, price: item.price, quantity: qty }))),
    );
  };
}
