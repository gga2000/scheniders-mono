import type { SectionRenderContext } from "../../../_types";
import type { Category, Product } from "../../../types";
import { categoryName } from "./category-name";
import { liveProducts } from "./product-tile";

export interface StockedCategory {
  key: string;
  name: string;
  href: string;
  products: Product[];
  /** Null for the one group of a shop that has no categories yet. */
  category: Category | null;
}

/** The shop's visible categories that have goods in them, in its own order.
 *  A shop with no categories yet is one group with no name. */
export function stockedCategories(ctx: SectionRenderContext): StockedCategory[] {
  const live = liveProducts(ctx.products);
  const stocked = [...ctx.categories]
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
  if (stocked.length > 0 || live.length === 0) return stocked;
  return [{ key: "all", name: "", href: "/products", products: live, category: null }];
}
