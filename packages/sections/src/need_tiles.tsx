// =====================================================================
// Section — need_tiles
// =====================================================================
// «شنو تحتاجين؟»: soft tiles for what a shopper needs ("dry skin",
// "glow"), each mapped by the merchant to a category or to one value of
// one of their product attributes. Tapping a tile narrows the catalogue
// grid on the same page in place (the grid reads the page-level store in
// `helpers/catalog-query.ts`); tapping it again, or «امسح», clears it.
//
// Honest by construction: a tile shows only when at least one product
// answers it. With no tile answered, the store's own categories stand in on
// the home page, so a new store sees its real shelves rather than an empty
// promise; a category page then shows no tiles (it is one shelf already).
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import type { CatalogNeed } from "./helpers/catalog-query";
import { matchesNeed } from "./helpers/catalog-filter";
import { PRODUCT_TINTS, tintFor } from "./helpers/product-tint";
import type { NeedTile } from "./need_tiles.client";
import { NeedTilesClient } from "./need_tiles.lazy";

const tintNames = Object.keys(PRODUCT_TINTS) as [keyof typeof PRODUCT_TINTS, ...(keyof typeof PRODUCT_TINTS)[]];

const itemSchema = z.object({
  label_i18n: i18nStringSchema,
  sub_i18n: i18nStringOptional,
  /** A Material Symbols name. */
  icon: z.string().optional(),
  tint: z.enum(tintNames).optional().catch(undefined),
  /** Either a category (by slug) ... */
  category_slug: z.string().optional(),
  /** ... or one value of one of the merchant's attributes. */
  attribute_key: z.string().optional(),
  attribute_value: z.string().optional(),
});

const schema = z.object({
  heading_i18n: i18nStringOptional,
  items: z.array(itemSchema).max(8),
  /** How many category tiles stand in when no item has a product. */
  fallback_limit: z.number().int().min(0).max(8),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شنو تحتاجين؟", en: "What do you need?", ku: "پێویستت بە چییە؟" },
  items: [],
  fallback_limit: 4,
};

/** The tiles worth showing: each with at least one product behind it. */
export function resolveNeedTiles(props: Props, ctx: SectionRenderContext): NeedTile[] {
  const locale = ctx.runtime.locale;
  const ids = ctx.category_product_ids;
  const count = (need: CatalogNeed) => ctx.products.filter((p) => matchesNeed(p, need, ids)).length;

  const fromItems: NeedTile[] = [];
  props.items.forEach((item, i) => {
    const category = item.category_slug
      ? ctx.categories.find((c) => c.slug === item.category_slug)
      : undefined;
    const label = resolveI18n(item.label_i18n, locale).trim();
    if (!label) return;
    const need: CatalogNeed = category
      ? { id: `need-${i}`, label, category_id: category.id }
      : { id: `need-${i}`, label, attribute_key: item.attribute_key, attribute_value: item.attribute_value };
    if (count(need) === 0) return;
    fromItems.push({
      need,
      sub: resolveI18n(item.sub_i18n, locale).trim(),
      icon: item.icon ?? "spa",
      tint: tintFor(need.id + label, item.tint),
    });
  });
  if (fromItems.length > 0) return fromItems;
  // On a category page the shopper has already picked a shelf: other
  // shelves as tiles would narrow it to their overlap, and its own tile
  // would change nothing.
  if (ctx.category) return [];

  const fallback: NeedTile[] = [];
  for (const c of ctx.categories) {
    if (fallback.length >= props.fallback_limit) break;
    if (c.is_visible === false) continue;
    const need: CatalogNeed = { id: `cat-${c.id}`, label: c.name, category_id: c.id };
    if (count(need) === 0) continue;
    fallback.push({ need, sub: "", icon: "category", tint: tintFor(c.id) });
  }
  return fallback;
}

function NeedTilesRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const tiles = resolveNeedTiles(props, ctx);
  if (tiles.length === 0) return null;
  return (
    <NeedTilesClient
      tiles={tiles}
      heading={resolveI18n(props.heading_i18n, ctx.runtime.locale)}
      locale={ctx.runtime.locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "need_tiles",
  category: "products",
  name: { en: "Need tiles", ar: "مربعات الاحتياج" },
  description: {
    en: "Soft tiles for what shoppers need (dry skin, glow). A tap filters the product grid below in place.",
    ar: "مربعات ناعمة للي يحتاجه الزبون (بشرة جافة، نضارة). اللمسة تفلتر المنتجات اللي تحتها بنفس الصفحة.",
  },
  thumbnail: "/sections/need_tiles.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  // Attribute needs read each product's attributes.
  needsProductAttributes: (raw) => {
    const items = (raw as { items?: unknown } | null)?.items;
    return Array.isArray(items) && items.some((i) => typeof (i as { attribute_key?: unknown })?.attribute_key === "string");
  },
  render: NeedTilesRender,
};

registerSection(definition);
export default definition;
