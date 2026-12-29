// The ways into the shop a t2 look draws (tiles, a list, a job board): the
// merchant's own entries, or the shop's live categories when there are none.
// A category with nothing in it is left out once the shop sells something, and
// when that leaves no choice the shop's own categories take their place.

import { z } from "zod";
import { EXAMPLE_PRODUCT_ID_PREFIX, resolveI18n } from "@scheniders/shared";
import type { SectionRenderContext } from "../../_types";
import { i18nStringOptional } from "../../_schema";
import { pickedProducts, picksFrom } from "../../helpers/picked-products";
import { cardName } from "../../helpers/product-name";
import { slugInLink } from "../../helpers/slug-in-link";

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

export interface Door {
  key: string;
  label: string;
  href: string;
  image: string | null;
  /** Live products behind it; null when it is not a category. */
  count: number | null;
}

export function resolveDoors(items: readonly DoorItem[], ctx: SectionRenderContext, limit = 12): Door[] {
  const locale = ctx.runtime.locale;
  const members = ctx.category_product_ids ?? {};
  const byId = new Map(ctx.products.map((p) => [p.id, p]));
  const examplesOnly = ctx.products.length > 0 && ctx.products.every((p) => p.id.startsWith(EXAMPLE_PRODUCT_ID_PREFIX));
  const photoFrom = (catId: string) =>
    (members[catId] ?? []).map((id) => byId.get(id)?.image_url).find((u) => Boolean(u)) ??
    ctx.products.find((p) => p.category_id === catId && p.image_url)?.image_url ??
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
      const label = resolveI18n(it.label_i18n, locale).trim() || cat?.name || (product ? cardName(product) : "");
      if (!label) return [];
      return [
        {
          key: `${i}-${href}`,
          label,
          href,
          image:
            it.image_url?.trim() ||
            product?.image_url ||
            cat?.image_url ||
            (cat ? photoFrom(cat.id) : null) ||
            (examplesOnly ? (ctx.products[i % ctx.products.length].image_url ?? null) : null),
          count: count || null,
        },
      ];
    })
    .slice(0, limit);
  // The template's doors were for another shop: open this one's own.
  return doors.length > 1 ? doors : live();
}
