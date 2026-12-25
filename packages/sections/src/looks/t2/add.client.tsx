"use client";

// The add button of every t2 look: one behaviour (the store's one cart, real
// stock as the ceiling, the same pixel event), dressed by the look's classes.
// It turns into − / count / + once the product is in the cart.

import { pixelContentsFromItems, type LocaleCode } from "@scheniders/shared";
import { useCart, useCartHydrated } from "../../helpers/cart-store";
import { trackPixel } from "../../helpers/pixels";
import { cn } from "../../helpers/utils";
import { T2Icon } from "./icons";
import { t2String, type AddItem } from "./kit";

export function useAdd(item: AddItem) {
  const hydrated = useCartHydrated();
  const inCart = useCart((s) => s.items.find((i) => i.product_id === item.id && i.variant_id === null)?.quantity ?? 0);
  const addItem = useCart((s) => s.addItem);
  const updateQuantity = useCart((s) => s.updateQuantity);
  const qty = hydrated ? inCart : 0;
  return {
    qty,
    full: qty >= item.max,
    add: () => {
      if (qty >= item.max) return;
      addItem({
        product_id: item.id,
        variant_id: null,
        name: item.name,
        variant_name: null,
        price: item.price,
        quantity: 1,
        image_url: item.image_url,
        base_price: item.price,
        ...(item.price_tiers ? { price_tiers: item.price_tiers } : {}),
      });
      trackPixel("AddToCart", pixelContentsFromItems([{ product_id: item.id, price: item.price, quantity: 1 }]));
    },
    less: () => updateQuantity(item.id, null, qty - 1),
  };
}

export function AddButton({
  item,
  locale,
  className,
  stepperClassName,
  label = false,
}: {
  item: AddItem;
  locale: LocaleCode;
  /** The plain button's look. */
  className: string;
  /** The − n + row's look. */
  stepperClassName: string;
  /** Show «ضيف» beside the plus. */
  label?: boolean;
}) {
  const { qty, full, add, less } = useAdd(item);
  if (qty === 0) {
    return (
      <button
        type="button"
        onClick={add}
        aria-label={t2String("add_named", locale, { name: item.name })}
        className={cn("inline-flex shrink-0 items-center justify-center gap-1.5 transition-transform duration-bk-fast active:scale-95 motion-reduce:transition-none", className)}
      >
        <T2Icon name="plus" className="h-4 w-4" />
        {label && <span>{t2String("add_short", locale)}</span>}
      </button>
    );
  }
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-between [direction:ltr]", stepperClassName)}>
      <button type="button" onClick={less} aria-label={t2String("less", locale)} className="grid h-full min-h-10 w-10 place-items-center">
        <T2Icon name="minus" className="h-4 w-4" />
      </button>
      <bdi aria-live="polite" className="min-w-5 text-center text-sm font-bold tabular-nums">
        {qty}
      </bdi>
      <button
        type="button"
        onClick={add}
        disabled={full}
        aria-label={t2String("more", locale)}
        className="grid h-full min-h-10 w-10 place-items-center disabled:opacity-35"
      >
        <T2Icon name="plus" className="h-4 w-4" />
      </button>
    </span>
  );
}
