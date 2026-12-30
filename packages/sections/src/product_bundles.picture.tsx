"use client";

// =====================================================================
// product_bundles: an offer with its own picture
// =====================================================================
// The merchant made one photo of the products together (Product photos >
// Offer picture). It leads the card, with what the shopper pays and saves
// under it and one button that puts all of them in the cart.
// =====================================================================

import { resolveI18n, type Bundle, type LocaleCode } from "@scheniders/shared";
import type { Product } from "./types";
import { AddToCartButton } from "./helpers/add-to-cart-button";
import { formatPrice } from "./helpers/format";
import { MaterialIcon } from "./helpers/primitives";
import { cardName } from "./helpers/product-name";
import { readsRtl } from "./helpers/reading";
import { cn } from "./helpers/utils";

const WORDS = {
  two: { ar: "الاثنين سوا", en: "Both together", ku: "هەردووکیان پێکەوە" },
  three: { ar: "الثلاثة سوا", en: "All three together", ku: "هەر سێکیان پێکەوە" },
  save: { ar: "توفّر", en: "You save", ku: "پاشەکەوت" },
  add_two: { ar: "ضيف الاثنين للسلة", en: "Add both to cart", ku: "هەردووکیان بخە سەبەتە" },
  add_three: { ar: "ضيف الثلاثة للسلة", en: "Add all three to cart", ku: "هەر سێکیان بخە سەبەتە" },
} as const;

export function PictureBundle({
  bundle,
  picture,
  products,
  regular,
  saving,
  locale,
  onAdd,
}: {
  bundle: Bundle;
  picture: string;
  products: readonly Product[];
  regular: number;
  saving: number;
  locale: LocaleCode;
  onAdd: () => void;
}) {
  const pair = products.length === 2;
  const title = resolveI18n(bundle.name, locale).trim() || WORDS[pair ? "two" : "three"][locale];
  return (
    <article
      data-offer-picture={bundle.id}
      className={cn("mx-auto w-full max-w-xl overflow-hidden rounded-bk-card bg-bk-surface-alt", readsRtl(locale) && "[direction:rtl]")}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- the shop's own storage host, already sized for a phone */}
      <img src={picture} alt={products.map((p) => p.name).join(" + ")} loading="lazy" className="aspect-square w-full object-cover" />
      <div className="p-bk-md">
        <p className="font-display text-xl font-bold text-bk-ink text-balance">{title}</p>
        <p className="mt-1 font-body text-sm text-bk-ink-soft">{products.map((p) => cardName(p)).join(" + ")}</p>
        <div className="mt-bk-sm flex flex-wrap items-baseline gap-x-bk-sm gap-y-1">
          <bdi className="font-display text-3xl font-black text-bk-primary-text">{formatPrice(regular - saving, locale)}</bdi>
          {saving > 0 ? (
            <>
              <bdi className="font-body text-sm text-bk-ink-soft line-through">{formatPrice(regular, locale)}</bdi>
              <span className="rounded-full bg-[#ffd29a] px-3 py-1 font-label text-sm font-bold text-[#1d1715]">
                {WORDS.save[locale]} <bdi>{formatPrice(saving, locale)}</bdi>
              </span>
            </>
          ) : null}
        </div>
        <AddToCartButton bg="ink" size="md" onAdd={onAdd} className="mt-bk-md w-full justify-center">
          <MaterialIcon name="add_shopping_cart" />
          {WORDS[pair ? "add_two" : "add_three"][locale]}
        </AddToCartButton>
      </div>
    </article>
  );
}
