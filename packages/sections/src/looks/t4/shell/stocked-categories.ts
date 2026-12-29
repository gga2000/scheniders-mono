import type { SectionRenderContext } from "../../../_types";
import type { Category, Product } from "../../../types";
import { categoryName } from "./category-name";
import { liveProducts } from "./product-tile";

export interface StockedCategory {
  key: string;
  name: string;
  href: string;
  products: Product[];
  category: Category;
}

/** The shop's visible categories that have goods in them, in its own order.
 *  None in a shop that sorts nothing into categories: its goods stand in the
 *  page's product grid, not a second time under no name. */
export function stockedCategories(ctx: SectionRenderContext): StockedCategory[] {
  const live = liveProducts(ctx.products);
  return [...ctx.categories]
    .filter((c) => c.is_visible !== false)
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
    .map((category): StockedCategory => {
      const members = new Set(ctx.category_product_ids?.[category.id] ?? []);
      return {
        key: category.id,
        name: categoryName(category, ctx.runtime.locale),
        href: `/categories/${encodeURIComponent(category.slug)}`,
        products: live.filter((p) => members.has(p.id) || p.category_id === category.id),
        category,
      };
    })
    .filter((group) => group.products.length > 0);
}
