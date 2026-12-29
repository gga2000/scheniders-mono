// Which parts the builder on the home page («ركّب مكتبك») puts on the desk, and
// the products each can be swapped for.
// Read on the server only, like the kinds it goes by: outside the section's own
// file, so the merchant app's copy of the section goes without it.

import { EXAMPLE_PRODUCT_ID_PREFIX, resolveI18n } from "@scheniders/shared";
import type { SectionRenderContext } from "../../../_types";
import { slugInLink } from "../../../helpers/slug-in-link";
import { showable } from "../kit";
import { inCategory, onceEach, shopKinds, type Kind } from "./kinds";
import { isReady, toPartItem } from "./parts";
import type { Part } from "./setup_builder.client";
import type { Props } from "./setup_builder";

/** One part is no set. */
export const LEAST = 2;

const toPart = ({ key, label, field, products }: Kind): Part => ({ key, label, field, options: products.slice(0, 8).map(toPartItem) });

/** The first part has the large photo: of the shop's own kinds that is the dearest. */
function dearestFirst(parts: Part[]): Part[] {
  const [dearest] = [...parts].sort((a, b) => b.options[0].price - a.options[0].price);
  return [...parts.filter((part) => part === dearest), ...parts.filter((part) => part !== dearest)];
}

export function resolveParts(props: Props, ctx: SectionRenderContext): Part[] {
  const { locale } = ctx.runtime;
  const pool = showable(ctx.products).filter(isReady);
  const own = (): Part[] => dearestFirst(shopKinds(pool, ctx, locale).slice(0, 6).map(toPart));
  if (props.items.length === 0) return own();
  // Our examples stand in none of the shop's categories: their set ends with
  // the desk's main parts, so the builder reads it from the end.
  const examples = pool.length > 0 && pool.every((p) => p.id.startsWith(EXAMPLE_PRODUCT_ID_PREFIX));
  const chosen = onceEach(
    props.items.map((it, i) => {
      const slug = slugInLink(it.href, "categories");
      const cat = slug ? ctx.categories.find((c) => (c.slug ?? c.id) === slug) : undefined;
      const label = resolveI18n(it.label_i18n, locale).trim() || cat?.name || "";
      return { key: `${i}`, label, field: `items[${i}].label_i18n`, products: examples ? pool.slice(-1 - i, pool.length - i) : cat ? inCategory(pool, cat.id, ctx) : [] };
    }),
  ).map(toPart);
  return chosen.length >= LEAST ? chosen : own();
}
