// The shop's own products on the fridge's door: small photos of them, each
// under a magnet, with the price in the white edge below.

import type { CSSProperties } from "react";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import type { Product } from "../../../types";
import { formatPriceParts } from "../../../helpers/format";
import { isOptimizableImageHost } from "../../../helpers/image";
import { nameWidth } from "../../../helpers/name-width";
import { cardName } from "../../../helpers/product-name";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { productHref } from "../kit";
import { isCutOut } from "../pic";

/** How many hang there. */
export const DOOR_PRINTS = 2;

export function DoorPrints({ products, locale }: { products: readonly Product[]; locale: LocaleCode }) {
  return products.slice(0, DOOR_PRINTS).map((p) => {
    const src = p.image_url ?? "";
    const { amount, currency } = formatPriceParts(p.price, locale);
    return (
      <li key={p.id} className="en-snap">
        <StoreLink href={productHref(p)} draggable={false} aria-label={`${cardName(p)}، ${amount} ${currency}`}>
          <span className="en-shot">
            <Image src={src} alt="" fill sizes="140px" draggable={false} unoptimized={!isOptimizableImageHost(src)} className={cn(isCutOut(src) ? "object-contain p-[9%]" : "object-cover")} />
          </span>
          <span className="en-tab" style={{ "--ems": nameWidth(amount) + 0.6 * nameWidth(currency) + 0.15 } as CSSProperties}>
            <bdi>{amount}</bdi> <small>{currency}</small>
          </span>
        </StoreLink>
      </li>
    );
  });
}
