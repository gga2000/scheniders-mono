// The ways into the shop a t2 look draws (tiles, a list, a job board): the
// merchant's own entries, or the shop's live categories when there are none.
// A category with nothing in it is left out once the shop sells something, and
// when that leaves no choice the shop's own categories take their place.

import { z } from "zod";
import { EXAMPLE_PRODUCT_ID_PREFIX, resolveI18n, type StoreConfigV2 } from "@scheniders/shared";
import type { SectionRenderContext, ShopShelves } from "../../_types";
import { i18nStringOptional } from "../../_schema";
import { editorialUnitsLeft } from "../../helpers/editorial-card";
import { pickedProducts, picksFrom } from "../../helpers/picked-products";
import { slugInLink } from "../../helpers/slug-in-link";
import type { Product } from "../../types";
import { shownName } from "./kit";

export const doorSchema = z.object({
  label_i18n: i18nStringOptional,
  /** A category («/categories/…»), a product or any page. */
  href: z.string().optional(),
  /** Empty: the category's own photo, else a product from it; the product's
   *  own when it leads to one. */
  image_url: z.string().describe("image").optional(),
});
export type DoorItem = z.infer<typeof doorSchema>;

/** The products the doors in `items` open (`SectionDefinition.picks`). */
export const doorPicks = (raw: unknown): string[] =>
  picksFrom("items", "href")(raw).flatMap((href) => slugInLink(href, "products") ?? []);

/** How many doors a section draws at most. */
export const DOORS = 8;

/** `doorPicks`, for a section that opens its doors on the page itself: the
 *  first `each` products behind every one of them too. */
export const openedPicks =
  (each: number) =>
  (raw: unknown, _commerce?: StoreConfigV2["commerce"] | null, shelves?: ShopShelves): string[] => {
    const members = shelves?.category_product_ids ?? {};
    const filled = (shelves?.categories ?? []).filter((c) => (members[c.id]?.length ?? 0) > 0);
    const links = picksFrom("items", "href")(raw);
    const named = links.flatMap((href) => slugInLink(href, "categories") ?? []);
    const own = filled.filter((c) => named.includes(c.slug ?? c.id));
    // Fewer than two doors, and the shop's own categories take their place (resolveDoors).
    const open = own.length + links.length - named.length > 1 ? own : filled.slice(0, DOORS);
    return [...doorPicks(raw), ...open.flatMap((c) => members[c.id].slice(0, each))];
  };

export interface Door {
  key: string;
  label: string;
  /** Where its name is written in `items`; none for the shop's own category. */
  field?: string;
  href: string;
  image: string | null;
  /** The merchant chose that photo for it. */
  chosen: boolean;
  /** The id of the category it opens; null for a product or any other page. */
  category: string | null;
  /** Live products behind it; null when it is not a category. */
  count: number | null;
}

/** Up to `limit` products of a category, out of those the page has (`openedPicks`
 *  has it read them): with a photo and in stock first. */
export function goodsBehind(category: string, ctx: SectionRenderContext, limit: number): Product[] {
  const members = new Set(ctx.category_product_ids?.[category] ?? []);
  const goods = [...new Map([...ctx.products, ...(ctx.picked_products ?? [])].map((p) => [p.id, p])).values()].filter((p) => members.has(p.id));
  const ready = (p: Product) => Boolean(p.image_url) && editorialUnitsLeft(p) > 0;
  return [...goods.filter(ready), ...goods.filter((p) => !ready(p))].slice(0, limit);
}

export function resolveDoors(items: readonly DoorItem[], ctx: SectionRenderContext, limit = DOORS): Door[] {
  const locale = ctx.runtime.locale;
  const members = ctx.category_product_ids ?? {};
  const byId = new Map(ctx.products.map((p) => [p.id, p]));
  const examplesOnly = ctx.products.length > 0 && ctx.products.every((p) => p.id.startsWith(EXAMPLE_PRODUCT_ID_PREFIX));
  const photoFrom = (catId: string) =>
    (members[catId] ?? []).map((id) => byId.get(id)?.image_url).find((u) => Boolean(u)) ??
    ctx.products.find((p) => p.category_id === catId && p.image_url)?.image_url ??
    // A big shop's page holds only some of its products: any other one of the category.
    ctx.category_covers?.[catId]?.image ??
    null;

  const live = (): Door[] =>
    ctx.categories
      .filter((c) => (members[c.id]?.length ?? 0) > 0)
      .slice(0, limit)
      .map((c) => ({
        key: c.id,
        label: c.name,
        href: `/categories/${encodeURIComponent(c.slug ?? c.id)}`,
        image: c.image_url || photoFrom(c.id),
        chosen: false,
        category: c.id,
        count: members[c.id]?.length ?? null,
      }));
  if (items.length === 0) return live();
  const doors = items
    .flatMap((it, i): Door[] => {
      const href = it.href?.trim() || "/products";
      const slug = slugInLink(href, "categories");
      const cat = slug ? ctx.categories.find((c) => (c.slug ?? c.id) === slug) : undefined;
      const count = cat ? (members[cat.id]?.length ?? 0) : null;
      const productKey = slugInLink(href, "products");
      const product = productKey ? pickedProducts([productKey], ctx)[0] : undefined;
      // A door to a category the shop does not have, or has nothing in, stays
      // shut, and so does one to a product it no longer shows.
      if (((slug && !count) || (productKey && !product)) && !examplesOnly) return [];
      const label = resolveI18n(it.label_i18n, locale).trim() || cat?.name || (product ? shownName(product) : "");
      if (!label) return [];
      return [
        {
          key: `${i}-${href}`,
          label,
          field: `items[${i}].label_i18n`,
          href,
          image:
            it.image_url?.trim() ||
            product?.image_url ||
            cat?.image_url ||
            (cat ? photoFrom(cat.id) : null) ||
            (examplesOnly ? (ctx.products[i % ctx.products.length].image_url ?? null) : null),
          chosen: Boolean(it.image_url?.trim()),
          category: cat?.id ?? null,
          count: count || null,
        },
      ];
    })
    .slice(0, limit);
  // The template's doors were for another shop: open this one's own.
  return doors.length > 1 ? doors : live();
}
