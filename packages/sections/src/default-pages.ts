// =====================================================================
// Pages the store fills when the merchant left them empty
// =====================================================================
// A builder page with no sections never shows shoppers a blank page or
// the pre-builder page, which promised every shop's shoppers a call within
// 30 minutes, same-day dispatch and a check before paying:
//   - a policy page shows the policy written from the shop's settings
//     (withBuiltPolicy, shared/policy-pages);
//   - the thank-you page shows the order confirmation with its defaults.
//
// The live store and the editor preview read a page through this, so the
// merchant sees what shoppers see. The sections it adds are not in the
// page config: the preview renders them as stand-ins (RenderSection
// `standIn`), which the editor never offers for selecting or editing, and
// the editor's empty-page card adds them to the page, where the merchant
// changes them.
// =====================================================================

import type { PageConfig, PageId, SectionInstance } from "@scheniders/shared";
import { policyKindForPage, withBuiltPolicy } from "@scheniders/shared/policy-pages";
import order_confirmation from "./order_confirmation";

interface DefaultSection {
  readonly type: string;
  readonly defaultProps: Record<string, unknown>;
}

/** The sections each page shows with its defaults when it has none. */
const DEFAULT_SECTIONS: Partial<Record<PageId, readonly DefaultSection[]>> = {
  checkout_success: [order_confirmation],
};

/**
 * The page as shoppers see it. A policy page or a thank-you page with no
 * sections comes back with the sections the store shows there; any other
 * page, and a page that has sections, comes back as it is.
 */
export function withDefaultSections(page: PageConfig): PageConfig {
  if (policyKindForPage(page.page_id) !== null) return withBuiltPolicy(page);
  if (Array.isArray(page.sections) && page.sections.length > 0) return page;
  const defaults = DEFAULT_SECTIONS[page.page_id];
  if (!defaults) return page;
  return {
    ...page,
    sections: defaults.map(
      (def): SectionInstance => ({
        id: `${page.page_id}-default-${def.type}`,
        type: def.type,
        enabled: true,
        base: def.defaultProps,
      }),
    ),
  };
}

/** True when the store fills `pageId` by itself while it has no sections,
 *  so the page previews even when the config does not hold it. */
export function hasDefaultSections(pageId: PageId): boolean {
  return withDefaultSections({ page_id: pageId, sections: [] }).sections.length > 0;
}
