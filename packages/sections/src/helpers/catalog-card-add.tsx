"use client";

// =====================================================================
// CatalogCardAdd — the add button that becomes a − / count / + stepper
// =====================================================================
// Reads and writes the one cart every other surface uses, so the count on
// a card, the header badge, the cart bar and the cart page always agree.
// The count never goes above the units a shopper can actually order, and
// a sold-out product never reaches here (the card shows «خلص» instead).
// Until the persisted cart has loaded, the plain add button shows: the
// server never knows the cart, so drawing a stepper first would be a
// hydration mismatch.
// =====================================================================

import { pixelContentsFromItems, type LocaleCode } from "@scheniders/shared";
import type { Product } from "../types";
import { useCart, useCartHydrated } from "./cart-store";
import { trackPixel } from "./pixels";
import { MaterialIcon } from "./primitives";
import { souqString } from "./souq-strings";
import { QuantityNumber } from "./quantity-number";
import { useEarlyTap } from "./use-early-tap";
import { cn, PRESSABLE } from "./utils";

export function CatalogCardAdd({
  product,
  maxQty,
  locale,
}: {
  product: Product;
  /** Units a shopper can order now (real stock). */
  maxQty: number;
  locale: LocaleCode;
}) {
  const hydrated = useCartHydrated();
  const qty = useCart(
    (s) => s.items.find((i) => i.product_id === product.id && i.variant_id === null)?.quantity ?? 0,
  );
  const addItem = useCart((s) => s.addItem);
  const updateQuantity = useCart((s) => s.updateQuantity);
  const shown = hydrated ? qty : 0;

  const add = () => {
    if (shown >= maxQty) return;
    addItem({
      product_id: product.id,
      variant_id: null,
      name: product.name,
      variant_name: null,
      price: product.price,
      quantity: 1,
      image_url: product.image_url ?? null,
      base_price: product.price,
      ...(product.price_tiers ? { price_tiers: product.price_tiers } : {}),
    });
    trackPixel(
      "AddToCart",
      pixelContentsFromItems([{ product_id: product.id, price: product.price, quantity: 1 }]),
    );
  };

  const earlyTap = useEarlyTap(add);

  const round =
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-40";

  if (shown === 0) {
    return (
      <button
        type="button"
        data-catalog-add
        {...earlyTap}
        onClick={add}
        aria-label={souqString("add_named", locale, { name: product.name })}
        className={cn(round, PRESSABLE)}
        style={{ backgroundColor: "var(--bk-primary, #1f5bff)", color: "var(--bk-on-primary, #ffffff)" }}
      >
        <MaterialIcon name="add" className="text-2xl" />
      </button>
    );
  }

  return (
    <div
      data-catalog-stepper
      // − on the left and + on the right in every locale, like the order
      // form's and the cart's steppers, even inside a right-to-left card.
      className="flex items-center gap-1 rounded-full p-0.5 [direction:ltr]"
      style={{ backgroundColor: "var(--bk-primary, #1f5bff)", color: "var(--bk-on-primary, #ffffff)" }}
    >
      <button
        type="button"
        onClick={() => updateQuantity(product.id, null, shown - 1)}
        aria-label={souqString("less", locale)}
        className={cn("flex h-10 w-10 items-center justify-center rounded-full", PRESSABLE)}
      >
        <MaterialIcon name={shown === 1 ? "delete" : "remove"} className="text-xl" />
      </button>
      <bdi
        aria-live="polite"
        aria-label={souqString("in_cart", locale, { count: shown })}
        className="min-w-5 text-center font-bk-display text-base font-black tabular-nums"
      >
        <QuantityNumber value={shown} />
      </bdi>
      <button
        type="button"
        onClick={add}
        disabled={shown >= maxQty}
        aria-label={souqString("more", locale)}
        className={cn("flex h-10 w-10 items-center justify-center rounded-full disabled:opacity-40", PRESSABLE)}
      >
        <MaterialIcon name="add" className="text-xl" />
      </button>
    </div>
  );
}
