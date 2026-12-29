"use client";

// One product, about to go in the bag: what it costs, whether it can be
// bought, and the add itself. The buying sections draw the button; the
// rules live here.
//
// A product sold by variant is bought as one of them, priced from the
// variant row (the checkout refuses a variant-less line for it), so nothing
// is added until the shopper has chosen. The merchant's quantity ladder sets
// the unit price, and the line carries its base and ladder so the cart can
// apply it again when the quantity changes there.
//
// It also tells the ads which product is being looked at, so a page that
// sells with any of these sections sends the view.

import { useEffect } from "react";
import { pixelContentsFromItems, resolveTierPrice } from "@scheniders/shared";
import type { Product } from "../types";
import { useCart } from "./cart-store";
import { trackPixel, trackProductView } from "./pixels";
import { stockLeftFor, useSelectedVariant } from "./variant-store";

export function useBuy(product: Product | undefined, quantity = 1) {
  const chosen = useSelectedVariant(product);
  const addItem = useCart((s) => s.addItem);
  const { variant, needsVariant } = chosen;
  const basePrice = variant?.price ?? product?.price ?? 0;
  const unitPrice = resolveTierPrice(product?.price_tiers, quantity, basePrice);
  // Before a variant is chosen there is no stock to count: the product row's
  // own stock is not what a variant product sells, so it waits for the
  // choice rather than reading as sold out.
  const soldOut = chosen.soldOut || !product || (!needsVariant && stockLeftFor(product, variant) <= 0);

  // One view a product, however many sections on the page sell it.
  const viewedId = product?.id;
  const viewedPrice = product?.price;
  useEffect(() => {
    if (!viewedId || typeof viewedPrice !== "number") return;
    trackProductView({ id: viewedId, price: viewedPrice });
  }, [viewedId, viewedPrice]);

  const add = () => {
    if (!product || soldOut || needsVariant) return false;
    addItem({
      product_id: product.id,
      variant_id: variant?.id ?? null,
      name: product.name,
      variant_name: variant?.name ?? null,
      price: unitPrice,
      quantity,
      image_url: variant?.image_url ?? product.image_url ?? null,
      base_price: basePrice,
      ...(product.price_tiers ? { price_tiers: product.price_tiers } : {}),
    });
    trackPixel("AddToCart", pixelContentsFromItems([{ product_id: product.id, price: unitPrice, quantity }]));
    return true;
  };

  return { chosen, basePrice, unitPrice, soldOut, needsVariant, add };
}
