"use client";

// The add button of every t2 look: one behaviour (the store's one cart, real
// stock as the ceiling, the same pixel event), dressed by the look's classes.
// It turns into − / count / + once the product is in the cart; a look with no
// room for these on a small tile folds them into the count (`folds`).

import { useEffect, useRef, useState } from "react";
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

/** How long − and + stay in reach after the last tap, where they fold. */
const STAYS = 2600;

export function AddButton({
  item,
  locale,
  className,
  stepperClassName,
  label = false,
  folds = false,
}: {
  item: AddItem;
  locale: LocaleCode;
  /** The plain button's look. */
  className: string;
  /** The − n + row's look. */
  stepperClassName: string;
  /** Show «ضيف» beside the plus. */
  label?: boolean;
  /** Some time after the last tap the − n + row says `data-folded`: the look
   *  may draw it as the count alone, which a tap opens again. */
  folds?: boolean;
}) {
  const { qty, full, add, less } = useAdd(item);
  const [open, setOpen] = useState(false);
  const row = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!folds || !open) return;
    const fold = setTimeout(() => {
      // Never under someone who is on it with the keyboard.
      if (!row.current?.querySelector(":focus-visible")) setOpen(false);
    }, STAYS);
    return () => clearTimeout(fold);
  }, [folds, open, qty]);

  if (qty === 0) {
    return (
      <button
        type="button"
        onClick={() => {
          add();
          setOpen(true);
        }}
        aria-label={t2String("add_named", locale, { name: item.name })}
        className={cn("inline-flex shrink-0 items-center justify-center gap-1.5 transition-transform duration-bk-fast active:scale-95 motion-reduce:transition-none", className)}
      >
        <T2Icon name="plus" className="h-4 w-4" />
        {label && <span>{t2String("add_short", locale)}</span>}
      </button>
    );
  }
  // In the order it is read: + ends the row, under the thumb that tapped «ضيف»
  // there, so that a second tap adds one more and never takes the first away.
  return (
    <span ref={row} data-folded={(folds && !open) || undefined} className={cn("inline-flex shrink-0 items-center justify-between", stepperClassName)}>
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
      {folds && <button type="button" data-unfold="" onClick={() => setOpen(true)} aria-label={t2String("count_in_cart", locale, { n: qty })} className="absolute inset-0 hidden" />}
    </span>
  );
}
