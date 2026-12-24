"use client";

// Put products in the cart from a look's own section, the way every other
// surface does: same cart, same AddToCart event.

import { pixelContentsFromItems } from "@scheniders/shared";
import { useCart } from "../../helpers/cart-store";
import { trackPixel } from "../../helpers/pixels";
import type { SlimProduct } from "./shared";

export function useAddProducts() {
  const addItem = useCart((s) => s.addItem);
  return (products: SlimProduct[]) => {
    const buyable = products.filter((p) => p.quick);
    if (buyable.length === 0) return;
    for (const p of buyable) {
      addItem({
        product_id: p.id,
        variant_id: null,
        name: p.name,
        variant_name: null,
        price: p.price,
        quantity: 1,
        image_url: p.image,
        base_price: p.price,
        ...(p.price_tiers ? { price_tiers: p.price_tiers } : {}),
      });
    }
    trackPixel("AddToCart", pixelContentsFromItems(buyable.map((p) => ({ product_id: p.id, price: p.price, quantity: 1 }))));
  };
}
