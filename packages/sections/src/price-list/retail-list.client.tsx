"use client";

import { pixelContentsFromItems, qtyLabel, type CartItem, type PriceListEntry } from "@scheniders/shared";
import { MAX_LINE_QUANTITY, useCart, useCartHydrated } from "../helpers/cart-store";
import { formatPriceParts } from "../helpers/format";
import { isOptimizableImageHost } from "../helpers/image";
import { trackPixel } from "../helpers/pixels";
import { readsRtl } from "../helpers/reading";
import { StoreLink } from "../helpers/store-context";
import type { PriceListOrderable } from "./order";
import { Glyph, type PriceListSheet } from "./parts";
import { PriceListPhone } from "./price-list-phone";
import { SizeSheet } from "./size-sheet";
import { Stepper } from "./stepper";
import { piecesText, priceListString } from "./strings";

interface Props {
  sheet: PriceListSheet;
  products: Readonly<Record<string, PriceListOrderable>>;
}

/** The list with the store's own prices: what is added goes in the store's cart. */
export function RetailPriceList({ sheet, products }: Props) {
  const { locale } = sheet;
  // The server never knows the cart, so every count starts at none.
  const hydrated = useCartHydrated();
  const saved = useCart((s) => s.items);
  const items = hydrated ? saved : [];
  const addItem = useCart((s) => s.addItem);
  const updateQuantity = useCart((s) => s.updateQuantity);

  const countOf = (productId: string, variantId: string | null) =>
    items.find((i) => i.product_id === productId && i.variant_id === variantId && !i.line_key)?.quantity ?? 0;

  const add = (entry: PriceListEntry, product: PriceListOrderable, variant: PriceListOrderable["variants"][number] | null) => {
    const price = variant?.price ?? product.price;
    const line: CartItem = {
      product_id: entry.id,
      variant_id: variant?.id ?? null,
      name: entry.name,
      variant_name: variant?.name ?? null,
      price,
      base_price: price,
      quantity: 1,
      image_url: entry.image,
      ...(product.tiers ? { price_tiers: product.tiers } : {}),
    };
    addItem(line);
    trackPixel("AddToCart", pixelContentsFromItems([{ product_id: entry.id, price, quantity: 1 }]));
  };

  const control = (entry: PriceListEntry) => {
    const product = products[entry.id];
    if (!product || entry.soldOut) return <span className="pl-gone">{priceListString("soldOut", locale)}</span>;
    if (product.box) {
      return (
        <StoreLink href={product.href} className="pl-step" aria-label={priceListString("pick", locale, { name: entry.name })}>
          <span className="pl-pick">
            <Glyph size={20} width={2.4}><path d={readsRtl(locale) ? "m14 6-6 6 6 6" : "m10 6 6 6-6 6"} /></Glyph>
          </span>
        </StoreLink>
      );
    }
    if (product.variants.length > 0) {
      return (
        <SizeSheet
          entry={entry}
          product={product}
          locale={locale}
          priceOf={(v) => v.price}
          countOf={(id) => countOf(entry.id, id)}
          maxOf={(v) => Math.min(v.left, MAX_LINE_QUANTITY)}
          onAdd={(id) => add(entry, product, product.variants.find((v) => v.id === id) ?? null)}
          onLess={(id) => updateQuantity(entry.id, id, countOf(entry.id, id) - 1)}
        />
      );
    }
    const count = countOf(entry.id, null);
    return (
      <Stepper
        name={entry.name}
        count={count}
        label={qtyLabel(product, count, locale)}
        max={Math.min(product.left, MAX_LINE_QUANTITY)}
        locale={locale}
        onAdd={() => add(entry, product, null)}
        onLess={() => updateQuantity(entry.id, null, count - 1)}
      />
    );
  };

  const count = items.reduce((sum, i) => sum + i.quantity, 0);
  const total = formatPriceParts(items.reduce((sum, i) => sum + i.price * i.quantity, 0), locale);
  // «3 قطع» is only true while nothing in the cart is sold by weight.
  const byAmount = items.some((i) => products[i.product_id]?.sell_unit);

  return (
    <PriceListPhone
      {...sheet}
      unoptimized={(src) => !isOptimizableImageHost(src)}
      link={(entry, className, children) => (
        <StoreLink href={products[entry.id]?.href ?? "/"} className={className}>{children}</StoreLink>
      )}
      add={control}
      bar={
        count > 0 && (
          <StoreLink href="/checkout">
            <Glyph size={24}><path d="M5 8h14l1 12H4L5 8ZM8.5 10V7a3.5 3.5 0 0 1 7 0v3" /></Glyph>
            {byAmount ? priceListString("orderPlain", locale) : priceListString("order", locale, { count: piecesText(count, locale) })}
            <span className="pl-num pl-total">{total.amount}<small>{total.currency}</small></span>
          </StoreLink>
        )
      }
    />
  );
}
