// Which products stand under a product's button («يمشي وياه»), best first.
// Read on the server only, like the kinds it goes by: outside the section's own
// file, so the merchant app's copy of the section goes without it.

import { normalizeArabic } from "@scheniders/shared";
import type { SectionRenderContext } from "../../../_types";
import { pickedProducts } from "../../../helpers/picked-products";
import { cardName } from "../../../helpers/product-name";
import type { Product } from "../../../types";
import { showable } from "../kit";
import type { Props } from "./desk_row";
import { shopKinds } from "./kinds";
import { isReady } from "./parts";

/** Fewer parts than this say nothing about a desk. */
export const LEAST = 2;

/** What is no part of a desk (kinds.ts) is of a kind when the names begin alike:
 *  «حامل جوال» and «حامل كتب». A name in Latin letters begins with its brand and
 *  says nothing here. */
const kindWord = (p: Product): string => /^[\u0600-\u06ff]+/.exec(normalizeArabic(cardName(p)))?.[0] ?? "";

/** One product of each kind the shop sells, but for the kind of `product`: the
 *  desk's main parts first, and what costs more than the product itself after the rest. */
function fromOtherKinds(product: Product, pool: readonly Product[], ctx: SectionRenderContext): Product[] {
  const seen = new Set([kindWord(product)]);
  const others = shopKinds([product, ...pool], ctx, ctx.runtime.locale).flatMap(({ products: [first, ...more] }) => {
    if ([first, ...more].includes(product)) return [];
    const word = kindWord(first);
    if (word && seen.has(word)) return [];
    seen.add(word);
    return [first];
  });
  const dear = others.filter((p) => p.price > product.price).sort((a, b) => a.price - b.price);
  return [...others.filter((p) => p.price <= product.price), ...dear];
}

export function resolveRow(props: Props, ctx: SectionRenderContext): Product[] {
  const { product } = ctx;
  if (!product) return [];
  const offered = (list: readonly Product[]) => showable(list).filter((p) => p.id !== product.id && isReady(p));
  const pool = offered([...new Map([...ctx.products, ...(ctx.picked_products ?? [])].map((p) => [p.id, p])).values()]);
  const row = [...offered(pickedProducts(props.product_ids ?? [], ctx)), ...fromOtherKinds(product, pool, ctx)];
  return [...new Map(row.map((p) => [p.id, p])).values()];
}
