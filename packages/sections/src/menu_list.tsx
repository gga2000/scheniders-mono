// =====================================================================
// Section — menu_list
// =====================================================================
// The whole menu on one scrolling page: the store's categories in its own
// order, each a heading with its dishes under it, and a bar of sticky
// tabs that follows the scroll and jumps on tap. Each row is the photo,
// the name, its short line, the price and a quick add that turns into a
// − 1 + stepper. A dish the merchant marked sold out shows greyed with
// «خلص اليوم» and cannot be added; a dish sold in options opens its page.
//
// Real only: rows are the store's own live products, grouped by category
// membership. Boxes are left out (they are built in box_builder, which
// gets its own tab when the page has one), and so are the categories
// that only hold box pieces, unless the merchant turns them on. With no
// product to show the section renders nothing.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import type { Category, Product } from "./types";
import { cardName } from "./helpers/product-name";
import { MenuListClient } from "./menu_list.lazy";
import type { MenuGroup } from "./menu_list.client";

const schema = z.object({
  /** The tab that jumps to the box builder, when the page has one. */
  box_tab_i18n: i18nStringOptional,
  /** Heading for dishes that are in no category. */
  other_i18n: i18nStringOptional,
  /** List the box-piece categories too, so a piece can be bought alone. */
  show_piece_categories: z.boolean(),
  /** How many dishes a category shows at most. */
  per_category: z.number().int().min(1).max(60),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  box_tab_i18n: { ar: "سوّي علبتك", en: "Build a box", ku: "قوتوو دروست بکە" },
  other_i18n: { ar: "أصناف ثانية", en: "More", ku: "زیاتر" },
  show_piece_categories: false,
  per_category: 40,
};

function pickName(c: Category, locale: "ar" | "en" | "ku"): string {
  if (locale !== "en" && c.name_ar) return c.name_ar;
  if (locale === "en" && c.name_en) return c.name_en;
  return c.name;
}

function pickDescription(c: Category, locale: "ar" | "en" | "ku"): string {
  if (locale !== "en" && c.description_ar) return c.description_ar;
  if (locale === "en" && c.description_en) return c.description_en;
  return c.description ?? "";
}

function isBox(p: Product): boolean {
  return typeof p.box_slots === "number" && p.box_slots >= 1 && !!p.box_category_id;
}

/** One line under the name: the product's short line, else its description's first. */
function dishLine(p: Product): string {
  const short = p.short_description?.trim();
  if (short) return short;
  const first = (p.description ?? "").replace(/<[^>]*>/g, " ").split(/\r?\n/).map((l) => l.trim()).find(Boolean);
  return first ?? "";
}

export function resolveMenu(props: Props, ctx: SectionRenderContext): { groups: MenuGroup[]; hasBoxes: boolean } {
  const locale = ctx.runtime.locale;
  const live = ctx.products.filter((p) => !p.is_archived && p.is_visible !== false);
  const boxes = live.filter(isBox);
  const pieceCategories = new Set(boxes.map((b) => b.box_category_id).filter((c): c is string => !!c));
  const dishes = live.filter((p) => !isBox(p));
  const placed = new Set<string>();
  const groups: MenuGroup[] = [];
  const categories = [...ctx.categories]
    .filter((c) => c.is_visible !== false)
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));

  const rowOf = (p: Product) => ({
    id: p.id,
    name: cardName(p),
    line: dishLine(p),
    price: p.price,
    image: p.image_url ?? null,
    soldOut: p.stock_quantity - p.reserved_quantity <= 0,
    byVariant: p.sold_by_variant === true,
    href: `/products/${encodeURIComponent(p.slug ?? p.id)}`,
  });

  for (const c of categories) {
    if (!props.show_piece_categories && pieceCategories.has(c.id)) continue;
    const members = new Set(ctx.category_product_ids?.[c.id] ?? []);
    // The store's own product order, each dish under its first category.
    const rows = dishes
      .filter((p) => !placed.has(p.id) && (members.has(p.id) || p.category_id === c.id))
      .slice(0, props.per_category);
    if (rows.length === 0) continue;
    for (const p of rows) placed.add(p.id);
    groups.push({ id: c.id, name: pickName(c, locale), description: pickDescription(c, locale), rows: rows.map(rowOf) });
  }

  // A dish in no shown category still belongs on the menu, unless it is a
  // box piece the merchant keeps to the box.
  const rest = dishes.filter((p) => {
    if (placed.has(p.id)) return false;
    if (props.show_piece_categories) return true;
    const members = [...pieceCategories].some(
      (c) => p.category_id === c || (ctx.category_product_ids?.[c] ?? []).includes(p.id),
    );
    return !members;
  });
  if (rest.length > 0) {
    groups.push({
      id: "other",
      name: resolveI18n(props.other_i18n, locale),
      description: "",
      rows: rest.slice(0, props.per_category).map(rowOf),
    });
  }
  return { groups, hasBoxes: boxes.length > 0 };
}

function MenuListRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { groups, hasBoxes } = resolveMenu(props, ctx);
  if (groups.length === 0) return null;
  const locale = ctx.runtime.locale;
  return (
    <MenuListClient
      groups={groups}
      boxTab={hasBoxes ? resolveI18n(props.box_tab_i18n, locale) : ""}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "menu_list",
  category: "products",
  name: { en: "Menu", ar: "المنيو" },
  description: {
    en: "Your whole menu on one page: sticky category tabs, a photo and price per dish, and quick add.",
    ar: "المنيو كله بصفحة وحدة: أقسام ثابتة فوق، صورة وسعر لكل صنف، وإضافة بضغطة.",
  },
  thumbnail: "/sections/menu_list.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  needsFullCatalogue: true,
  render: MenuListRender,
};

registerSection(definition);
export default definition;
