// =====================================================================
// page-structured-data — schema derived from what a page actually renders
// =====================================================================
// The rule here is that nothing is re-derived. The product list comes
// from the grid's own `selectProducts`, the questions come from the FAQ
// section's own items. Rebuilding either in the page is how a schema
// block ends up describing a different set of products than the one on
// screen — which is worse than emitting no schema at all.
//
// Every builder returns null when it has nothing true to say, and the
// caller drops nulls.
// =====================================================================

import { pageContexts, selectProducts } from "@scheniders/sections";
import type { SectionRenderContext, SectionTenant } from "@scheniders/sections";
import type { PageConfig, RuntimeContext } from "@scheniders/shared";
import { isSectionEnabled, resolveI18n } from "@scheniders/shared";
import type { Voice } from "@scheniders/shared/voice";
import { itemListJsonLd, faqJsonLd, faqItemsFromPage } from "./seo";

type JsonLdObject = Record<string, unknown>;

/**
 * `ItemList` for the merchandising grid, in the order it renders.
 *
 * Entries point at each product's own page, where the full `Product`
 * markup lives. The list does not restate those products — a duplicate
 * Product on a listing page is what gets flagged as mismatched.
 */
export function buildGridItemList(
  page: PageConfig,
  ctx: Omit<SectionRenderContext, "runtime">,
  runtime: RuntimeContext,
  baseUrl: string,
): JsonLdObject | null {
  const sections = (page.sections ?? []).filter((s) => isSectionEnabled(s, runtime));
  const at = sections.findIndex((s) => s.type === "product_grid");
  const base = sections[at]?.base;
  if (!base) return null;

  let products: ReturnType<typeof selectProducts>;
  try {
    // A grid can leave out what stands above it: it is read with the
    // context the page draws it with.
    products = selectProducts(base as never, { ...pageContexts(sections, runtime, ctx)[at], runtime });
  } catch {
    // A malformed grid config must not take the whole page down over
    // markup the shopper never sees.
    return null;
  }

  const items = products
    .filter((p) => p.slug || p.id)
    .map((p) => ({
      name: p.name,
      url: `${baseUrl}/products/${encodeURIComponent(p.slug ?? p.id)}`,
    }));

  const heading = resolveI18n(
    (base.heading_i18n as Parameters<typeof resolveI18n>[0]) ?? {},
    runtime.locale,
  );

  return itemListJsonLd({ name: heading || "", items });
}

/**
 * `FAQPage` from the questions the page actually shows — every enabled
 * `faq_accordion` / `faq_contact_split` on it, read the same way the FAQ
 * page reads them, answers decided by the store's settings.
 */
export function buildFaqSchema(
  page: PageConfig,
  runtime: RuntimeContext,
  tenant: SectionTenant,
  voice?: Voice,
): JsonLdObject | null {
  return faqJsonLd(faqItemsFromPage(page, runtime.locale, tenant, voice));
}
