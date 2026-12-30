// =====================================================================
// site_header — which categories the menu drawer lists, and with what
// =====================================================================
// Pure: the drawer is a client component, so the choice is made here,
// testable without a DOM.
//
// A category earns a row when the merchant marked it for the mobile drawer
// AND it currently has something to show. Its photo is the category's own
// image, else the first in-stock perfume in it, else the first perfume at
// all. Count and membership both come from `category_product_ids`, the
// same source the catalogue's chips use, so the drawer never advertises a
// number the category page then contradicts.
// =====================================================================

import type { SectionRenderContext } from "./_types";
import type { Category, Product } from "./types";
import type { DrawerCategory } from "./site_header.drawer";

/** More rows than this and the list stops being a menu; a look whose menu has room for more says so (LookPack). */
export const DRAWER_CATEGORY_LIMIT = 6;

function inStock(p: Product): boolean {
  return (p.stock_quantity ?? 0) - (p.reserved_quantity ?? 0) > 0;
}

function firstImage(p: Product | undefined): string | null {
  if (!p) return null;
  return p.images?.find((src) => src.trim() !== "") ?? null;
}

/** What a menu row says about a category besides its name. */
export interface CategoryCover {
  /** How many products it holds. */
  count: number;
  /** A photo from one of them. */
  image: string | null;
}

/** The menu's rows: the categories marked for it that hold something, in the
 *  merchant's order, each under its own image or else its cover's. */
export function drawerRows(
  categories: readonly Category[],
  coverOf: (categoryId: string) => CategoryCover | undefined,
  limit: number = DRAWER_CATEGORY_LIMIT,
): DrawerCategory[] {
  return categories
    .filter((c) => c.show_in_mobile_drawer !== false)
    .flatMap((c, order) => {
      const cover = coverOf(c.id);
      if (!cover || cover.count === 0) return [];
      return [
        {
          order,
          displayOrder: c.display_order ?? 0,
          row: { id: c.id, href: `/categories/${c.slug}`, label: c.name, count: cover.count, image: c.image_url ?? cover.image },
        },
      ];
    })
    .sort((a, b) => a.displayOrder - b.displayOrder || a.order - b.order)
    .slice(0, limit)
    .map((c) => c.row);
}

export function buildDrawerCategories(
  categories: readonly Category[],
  products: readonly Product[],
  categoryProductIds: Record<string, string[]> | undefined,
  limit?: number,
): DrawerCategory[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  const coverOf = (id: string): CategoryCover => {
    const members = (categoryProductIds?.[id] ?? []).map((m) => byId.get(m)).filter((p): p is Product => p !== undefined);
    const pick = members.find((p) => inStock(p) && firstImage(p)) ?? members.find((p) => firstImage(p));
    return { count: members.length, image: firstImage(pick) };
  };
  return drawerRows(categories, coverOf, limit);
}

/** The shop's departments, for the menu of a look and for a scene that names
 *  them. A page holds only some of a big shop's products: rows made from those
 *  would leave out every department that none of them is in, so they are read
 *  from the whole shop wherever the page has that (`category_covers`). */
export function shopDepartments(ctx: Pick<SectionRenderContext, "categories" | "products" | "category_product_ids" | "category_covers">, limit?: number): DrawerCategory[] {
  const covers = ctx.category_covers;
  return covers ? drawerRows(ctx.categories, (id) => covers[id], limit) : buildDrawerCategories(ctx.categories, ctx.products, ctx.category_product_ids, limit);
}
