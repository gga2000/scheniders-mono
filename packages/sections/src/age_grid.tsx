// =====================================================================
// Section — age_grid
// =====================================================================
// The store's products two to a row on bright tints, each with its age
// range badge («2–8 سنين»). With an age chosen in the age picker, only
// what fits that age shows and the grid pops back in; the category chips
// narrow it further. Tapping a card opens a sheet with the size row (the
// size for the age suggested from the store's own chart), gift wrap when
// the store wraps, and add to cart. A shared link still opens the full
// product page.
//
// Real only: ages, sizes, stock and prices are the merchant's; the size
// chart suggests nothing until the merchant reviews it; wrap shows only
// when the merchant turns it on.
// =====================================================================

import { z } from "zod";
import { activeSizeCharts, giftWrapPrice, resolveI18n, type Category } from "@scheniders/shared";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { AgeGridClient } from "./age_grid.lazy";
import type { KidsCategory } from "./age_grid.client";
import { kidsProducts, toKidsItem, type KidsItem } from "./helpers/kids-items";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** Chips for the store's categories above the grid. */
  show_categories: z.boolean(),
  /** How many products the grid holds at most. */
  limit: z.number().int().min(4).max(150),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: undefined,
  show_categories: true,
  limit: 60,
};

function pickName(c: Category, locale: "ar" | "en" | "ku"): string {
  if (locale !== "en" && c.name_ar) return c.name_ar;
  if (locale === "en" && c.name_en) return c.name_en;
  return c.name;
}

/** The grid's items and the categories that hold at least one of them. */
export function resolveAgeGrid(props: Props, ctx: SectionRenderContext): { items: KidsItem[]; categories: KidsCategory[] } {
  const locale = ctx.runtime.locale;
  const products = kidsProducts(ctx.products.filter((p) => p.is_visible !== false)).slice(0, props.limit);
  const categories = [...ctx.categories]
    .filter((c) => c.is_visible !== false)
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
  const items = products.map((p) => {
    const item = toKidsItem(p);
    const member = categories
      .filter((c) => p.category_id === c.id || (ctx.category_product_ids?.[c.id] ?? []).includes(p.id))
      .map((c) => c.id);
    return { ...item, categoryIds: member };
  });
  const shown = props.show_categories
    ? categories
        .filter((c) => items.some((i) => i.categoryIds.includes(c.id)))
        .map((c) => ({ id: c.id, name: pickName(c, locale) }))
    : [];
  return { items, categories: shown.length > 1 ? shown : [] };
}

function AgeGridRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { items, categories } = resolveAgeGrid(props, ctx);
  if (items.length === 0) return null;
  const commerce = ctx.tenant.store_config_v2?.commerce;
  return (
    <AgeGridClient
      heading={resolveI18n(props.heading_i18n, ctx.runtime.locale).trim()}
      items={items}
      categories={categories}
      charts={activeSizeCharts(commerce?.size_charts)}
      wrapPrice={giftWrapPrice(commerce?.gift_wrap)}
      locale={ctx.runtime.locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "age_grid",
  anchor: "shop",
  category: "products",
  name: { en: "Products by age", ar: "المنتجات حسب العمر" },
  description: {
    en: "Two to a row, with each product's age range. Follows the age picker, opens a sheet with the size for that age and gift wrap.",
    ar: "منتجين بكل سطر، وعلى كل واحد الأعمار اللي تناسبه. يمشي ويّا شريط العمر، ويفتح نافذة بيها القياس المناسب للعمر والتغليف.",
  },
  thumbnail: "/sections/age_grid.svg",
  valid_on: ["home", "category"],
  needsFullCatalogue: true,
  schema,
  defaultProps,
  render: AgeGridRender,
};

registerSection(definition);
export default definition;
