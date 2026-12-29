import type { SectionRenderContext } from "../../../_types";

/** A shop for the tests: one product in each of these categories. */
export function shopWith(categoryNames: string[], slugs: string[] = []): SectionRenderContext {
  const categories = categoryNames.map((name, i) => ({ id: `c${i}`, slug: slugs[i] ?? `c${i}`, name, name_ar: name, display_order: i }));
  const products = categories.map((c, i) => ({ id: `p${i}`, name: "منتج", price: 5000, is_active: true, category_id: c.id }));
  return { categories, products, runtime: { locale: "ar" } } as unknown as SectionRenderContext;
}
