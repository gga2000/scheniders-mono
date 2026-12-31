// =====================================================================
// Section registry
// =====================================================================
// In-memory map of `type` → `SectionDefinition`. Sections add themselves
// via `registerSection(def)` as a side effect when their module is first
// imported (see `sections/index.ts` for the barrel that triggers it).
//
// Re-registering the same `type` overwrites — this matters for HMR in
// dev where modules are re-evaluated on edit.
// =====================================================================

import type { PageId, SectionInstance, StoreConfigV2 } from "@scheniders/shared";
import type { AnySectionDefinition, SectionDefinition, ShopShelves } from "./_types";

const REGISTRY = new Map<string, AnySectionDefinition>();

export function registerSection<P>(def: SectionDefinition<P>): void {
  REGISTRY.set(def.type, def as AnySectionDefinition);
}

export function getSection(type: string): AnySectionDefinition | undefined {
  return REGISTRY.get(type);
}

export interface ListSectionsOptions {
  for_page?: PageId;
  category?: AnySectionDefinition["category"];
}

export function listSections(opts?: ListSectionsOptions): AnySectionDefinition[] {
  return [...REGISTRY.values()].filter((s) => {
    if (opts?.for_page && !s.valid_on.includes(opts.for_page)) return false;
    if (opts?.category && s.category !== opts.category) return false;
    return true;
  });
}

/**
 * Whether any enabled section on a page reads product attributes (see
 * `SectionDefinition.needsProductAttributes`). Tolerates a malformed
 * `sections` value the way RenderPage does (EC7): it renders nothing, so
 * it needs nothing.
 */
export function pageNeedsProductAttributes(
  sections: readonly SectionInstance[] | null | undefined,
): boolean {
  if (!Array.isArray(sections)) return false;
  return sections.some((s) => {
    if (!s.enabled) return false;
    const need = getSection(s.type)?.needsProductAttributes;
    // A predicate reads the stored props as they are (`base`, unparsed), so it has
    // to be defensive; it lets a section ask only when a setting needs it.
    return need === true || (typeof need === "function" && need(s.base));
  });
}

/**
 * True when an enabled section on the page lays out the whole menu
 * (`needsFullCatalogue`), so the route loads every product up to its menu
 * cap rather than the home page's first few.
 */
export function pageNeedsFullCatalogue(
  sections: readonly SectionInstance[] | null | undefined,
): boolean {
  if (!Array.isArray(sections)) return false;
  return sections.some((s) => s.enabled && getSection(s.type)?.needsFullCatalogue === true);
}

/**
 * True when an enabled section on the page quotes buyers (`needsReviews`), so
 * the route loads the reviews of the page's most reviewed product.
 */
export function pageNeedsReviews(
  sections: readonly SectionInstance[] | null | undefined,
): boolean {
  if (!Array.isArray(sections)) return false;
  return sections.some((s) => s.enabled && getSection(s.type)?.needsReviews === true);
}

/**
 * The products the page's enabled sections show by the merchant's own pick
 * (`SectionDefinition.picks`: ids or slugs), each once, in page order: in the
 * section as it is, and as each of its variants changes it. `shelves` for the
 * sections that open the shop's categories.
 */
export function pagePicks(
  sections: readonly SectionInstance[] | null | undefined,
  commerce?: StoreConfigV2["commerce"] | null,
  shelves?: ShopShelves,
): string[] {
  if (!Array.isArray(sections)) return [];
  const keys = (sections as readonly SectionInstance[]).flatMap((s) => {
    const picks = s.enabled ? getSection(s.type)?.picks : undefined;
    if (!picks) return [];
    return [s.base, ...(s.variants ?? []).map((v) => ({ ...s.base, ...v.override }))].flatMap((props) => picks(props, commerce, shelves));
  });
  return [...new Set(keys)];
}
