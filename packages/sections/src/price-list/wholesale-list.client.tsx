"use client";

import { useState } from "react";
import { productSoldBy, qtyLabel, type PriceListEntry } from "@scheniders/shared";
import { formatPriceParts } from "../helpers/format";
import { isOptimizableImageHost } from "../helpers/image";
import { whatsappDigits } from "../helpers/whatsapp";
import { pickKey, typedPieces, wholesaleMessage, wholesaleOrder, wholesaleStep, type PriceListOrderable, type WholesalePicks } from "./order";
import { Glyph, type PriceListSheet } from "./parts";
import { PriceListPhone } from "./price-list-phone";
import { SizeSheet } from "./size-sheet";
import { Stepper } from "./stepper";
import { priceListString } from "./strings";

/** The most of one product in an order. */
const MOST_PIECES = 9999;

interface Props {
  sheet: PriceListSheet;
  products: Readonly<Record<string, PriceListOrderable>>;
  /** The shop's WhatsApp; without one the list can only be read. */
  phone: string | null;
}

/** The wholesale list: the store never takes these prices, so the order goes to the shop in a message. */
export function WholesalePriceList({ sheet, products, phone }: Props) {
  const { locale, entries } = sheet;
  const [picks, setPicks] = useState<WholesalePicks>({});
  const order = wholesaleOrder(entries, products, picks);
  const total = formatPriceParts(order.total, locale);

  const step = (entry: PriceListEntry, variantId: string | null, change: 1 | -1) =>
    setPicks((old) => {
      const key = pickKey(entry.id, variantId);
      return { ...old, [key]: wholesaleStep(old[key] ?? 0, change, entry.minPieces, variantId !== null) };
    });

  const type = (entry: PriceListEntry, variantId: string | null, count: number) =>
    setPicks((old) => ({ ...old, [pickKey(entry.id, variantId)]: typedPieces(Math.min(count, MOST_PIECES), entry.minPieces, variantId !== null) }));

  const control = (entry: PriceListEntry) => {
    const product = products[entry.id];
    if (!product || entry.soldOut) return <span className="pl-gone">{priceListString("soldOut", locale)}</span>;
    if (!phone) return null;
    if (product.variants.length > 0) {
      return (
        <SizeSheet
          entry={entry}
          product={product}
          locale={locale}
          priceOf={() => entry.price}
          countOf={(id) => picks[pickKey(entry.id, id)] ?? 0}
          maxOf={(v) => (v.left > 0 ? MOST_PIECES : 0)}
          onAdd={(id) => step(entry, id, 1)}
          onLess={(id) => step(entry, id, -1)}
          onType={(id, typed) => type(entry, id, typed)}
        />
      );
    }
    const count = picks[pickKey(entry.id, null)] ?? 0;
    return (
      <Stepper
        name={entry.name}
        count={count}
        label={qtyLabel(entry, count, locale)}
        by={productSoldBy(entry)}
        max={MOST_PIECES}
        locale={locale}
        onAdd={() => step(entry, null, 1)}
        onLess={() => step(entry, null, -1)}
        onType={(typed) => type(entry, null, typed)}
      />
    );
  };

  return (
    <PriceListPhone
      {...sheet}
      unoptimized={(src) => !isOptimizableImageHost(src)}
      link={(_, className, children) => <span className={className}>{children}</span>}
      add={control}
      bar={
        phone && order.lines.length > 0 && (
          order.short ? (
            <p className="pl-short">{priceListString("short", locale, { count: order.short.count, name: `\u2068${order.short.name}\u2069` })}</p>
          ) : (
            <a href={`https://wa.me/${whatsappDigits(phone)}?text=${encodeURIComponent(wholesaleMessage(order, locale))}`} target="_blank" rel="noopener noreferrer">
              <Glyph size={24}><path d="M12 3.5a8.5 8.5 0 0 0-7.4 12.7L3.5 20.5l4.4-1.1A8.5 8.5 0 1 0 12 3.5ZM9 8.5c0 3.5 3 6.5 6.5 6.5l1-2-2.3-1.2-1 1a5 5 0 0 1-2-2l1-1L11 7.5l-2 1Z" /></Glyph>
              {priceListString("sendOrder", locale)}
              <span className="pl-num pl-total">{total.amount}<small>{total.currency}</small></span>
            </a>
          )
        )
      }
    />
  );
}
