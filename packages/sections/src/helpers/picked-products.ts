// =====================================================================
// Products the merchant picked by hand
// =====================================================================
// A page loads part of a big catalogue (the home its first 24 products), so
// a pick outside that part is read on its own and comes as
// `ctx.picked_products`. It stays apart from `ctx.products`: a list that
// fills itself ("newest", "all") must not change with what another section
// of the page picked. A section names its picks in its definition
// (`SectionDefinition.picks`), by id or, out of a link, by slug, and finds
// them here.
// Server-safe: no hooks, no "use client".
// =====================================================================

import type { SectionRenderContext } from "../_types";
import type { Product } from "../types";

/** What finding a pick takes of a section's context. */
export type PickSource = Pick<SectionRenderContext, "products" | "picked_products" | "product">;

/** The products behind `keys` (ids or slugs), in the merchant's order. One
 *  the store no longer shows is left out. */
export function pickedProducts(keys: readonly string[], ctx: PickSource): Product[] {
  const byKey = new Map<string, Product>();
  for (const p of [...(ctx.product ? [ctx.product] : []), ...(ctx.picked_products ?? []), ...ctx.products]) {
    if (p.slug) byKey.set(p.slug, p);
    byKey.set(p.id, p);
  }
  return keys.flatMap((key) => byKey.get(key) ?? []);
}

/** A `picks` for ids kept in the list `key`, or, with `field`, in that field
 *  of each of the list's items (one id, or a list of them). It reads the
 *  stored props as they are, so anything malformed is no pick. */
export const picksFrom =
  (key: string, field?: string) =>
  (raw: unknown): string[] => {
    const list = (raw as Record<string, unknown> | null)?.[key];
    if (!Array.isArray(list)) return [];
    return list
      .flatMap((item: unknown) => (field ? (item as Record<string, unknown> | null)?.[field] : item))
      .filter((id): id is string => typeof id === "string" && id !== "");
  };
