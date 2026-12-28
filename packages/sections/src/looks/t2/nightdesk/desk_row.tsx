// =====================================================================
// Section — desk_row
// =====================================================================
// Right under a product's button: what is still missing beside it. One product
// of every other kind the shop sells, each in the cart with one tap, and what
// the cart comes to beside the heading. The merchant's own picks stand first.
// Only products that can go straight in the cart are offered, and the price on
// a button is what that product costs. What the shopper already has makes room
// for the next part (desk_row.client.tsx).
// =====================================================================

import { z } from "zod";
import { normalizeArabic, resolveI18n, type StoreConfigV2 } from "@scheniders/shared";
import { namesAKind } from "@scheniders/shared/category-kind";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext, ShopShelves } from "../../../_types";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { cardName } from "../../../helpers/product-name";
import type { Product } from "../../../types";
import { showable } from "../kit";
import { Paint } from "../paint";
import { NIGHT_PARTS } from "./css";
import { DeskRowClient } from "./desk_row.lazy";
import { shopKinds } from "./kinds";
import { isReady, ROW_SHOWS, toPartItem } from "./parts";

/** What the browser is given: those to show, and as many to take the place of
 *  what the cart has. */
const MOST = 2 * ROW_SHOWS;
/** Fewer parts than this say nothing about a desk. */
const LEAST = 2;

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** Shown first; the shop's other kinds fill the row. */
  product_ids: z.array(z.string()).max(MOST).optional().catch(undefined),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "يمشي وياه", en: "Goes well with it", ku: "لەگەڵی دەگونجێت" },
  product_ids: [],
};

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
  return [...new Map(row.map((p) => [p.id, p])).values()].slice(0, MOST);
}

function DeskRow({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const row = resolveRow(props, ctx);
  if (row.length < LEAST) return null;
  return (
    <>
      <Paint look="nightdesk" css={NIGHT_PARTS} />
      <DeskRowClient parts={row.map(toPartItem)} heading={resolveI18n(props.heading_i18n, locale).trim()} locale={locale} />
    </>
  );
}

/** A page knows the shop's newest products. In a large shop those may be of one
 *  kind, so the first ones of every kind are read as well. */
const FIRST_OF_EACH = 2;
const picked = picksFrom("product_ids");
const picks = (raw: unknown, _commerce?: StoreConfigV2["commerce"] | null, shelves?: ShopShelves): string[] => [
  ...picked(raw),
  ...(shelves?.categories ?? []).filter((c) => namesAKind(c.name)).flatMap((c) => (shelves?.category_product_ids?.[c.id] ?? []).slice(0, FIRST_OF_EACH)),
];

const definition: SectionDefinition<Props> = {
  type: "desk_row",
  category: "conversion",
  name: { en: "What goes with it", ar: "شنو يمشي وياه" },
  description: {
    en: "Under the button: one product from each of your other categories, in the cart with one tap, and the cart's total.",
    ar: "جوّه الزر: منتج من كل تصنيف ثاني عندك، ينضاف للسلة بضغطة وحدة، ويا مجموع السلة.",
  },
  showsWhen: { en: "Needs 2 other products with a photo, sold without a choice of colour or size.", ar: "يحتاج منتجين ثانيين بيهم صورة، ينباعون بدون اختيار لون أو قياس.", at: "products" },
  thumbnail: "/sections/desk_row.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  picks,
  shows: (props, ctx) => {
    const row = resolveRow(props, ctx);
    return row.length < LEAST ? [] : row.slice(0, ROW_SHOWS).map((p) => p.id);
  },
  render: DeskRow,
};

registerSection(definition);
export default definition;
