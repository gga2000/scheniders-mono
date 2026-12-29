// The pieces for a scene with few places: one from every department before a
// second of any. A jeweller's five newest pieces are often five rings.

import type { SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";

export function mixed(products: Product[], ctx: SectionRenderContext): Product[] {
  const homes = new Map<string, string>();
  for (const { id } of ctx.categories) {
    for (const member of ctx.category_product_ids?.[id] ?? []) if (!homes.has(member)) homes.set(member, id);
  }
  const shown = new Map<string, number>();
  return products
    .map((product) => {
      const home = homes.get(product.id) ?? product.category_id ?? "";
      const turn = shown.get(home) ?? 0;
      shown.set(home, turn + 1);
      return { product, turn };
    })
    .sort((a, b) => a.turn - b.turn)
    .map(({ product }) => product);
}
