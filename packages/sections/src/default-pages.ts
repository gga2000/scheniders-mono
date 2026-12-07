// =====================================================================
// Pages the store fills when the merchant left them empty
// =====================================================================
// A builder page with no sections never shows shoppers a blank page or
// the pre-builder page, which promised every shop's shoppers a call within
// 30 minutes, same-day dispatch, delivery in 24 hours and a check before
// paying, told them it replies within 15 minutes and gave them a support
// email, hours and a city, in English, that no merchant set:
//   - a policy page shows the policy written from the shop's settings
//     (withBuiltPolicy, shared/policy-pages);
//   - the product page shows the product's photos and its buy box, with
//     their defaults: the buy box's cash-on-delivery card says a delivery
//     time only once the shop set one;
//   - the checkout, cart, tracking and thank-you pages show the sections
//     every store is seeded with there for ordering, with their defaults:
//     the order form and summary, the cart lines and totals, the order
//     tracker, the order confirmation;
//   - the contact and FAQ pages show the store's own questions, with their
//     defaults: answered from the shop's settings (a delivery time only
//     once one is set), with the shop's WhatsApp when it has a number.
// Nothing that makes a claim (trust strips and the like) comes with them.
//
// The live store (pickV2Page) and the editor preview read a page through
// this, so the merchant sees what shoppers see. The sections it adds are
// not in the page config: the preview renders them as stand-ins
// (RenderSection `standIn`), which the editor never offers for selecting
// or editing, and the editor's empty-page card adds them to the page,
// where the merchant changes them.
// =====================================================================

import type { PageConfig, PageId, SectionInstance } from "@scheniders/shared";
import { policyKindForPage, withBuiltPolicy } from "@scheniders/shared/policy-pages";
import cart_line_items from "./cart_line_items";
import cart_summary from "./cart_summary";
import checkout_form from "./checkout_form";
import checkout_order_summary from "./checkout_order_summary";
import faq_accordion from "./faq_accordion";
import faq_contact_split from "./faq_contact_split";
import order_confirmation from "./order_confirmation";
import order_tracker from "./order_tracker";
import post_purchase_offer from "./post_purchase_offer";
import pdp_buy_box from "./pdp_buy_box";
import pdp_gallery from "./pdp_gallery";

interface DefaultSection {
  readonly type: string;
  readonly defaultProps: Record<string, unknown>;
}

/** The sections each page shows with its defaults when it has none. */
const DEFAULT_SECTIONS: Partial<Record<PageId, readonly DefaultSection[]>> = {
  product: [pdp_gallery, pdp_buy_box],
  cart: [cart_line_items, cart_summary],
  checkout: [checkout_form, checkout_order_summary],
  checkout_success: [order_confirmation],
  contact: [faq_contact_split],
  faq: [faq_accordion],
  track: [order_tracker],
};

/**
 * The page as shoppers see it. A policy, product, checkout, cart, tracking,
 * thank-you, contact or FAQ page with no sections comes back with the
 * sections the store shows there; any other page, and a page that has
 * sections, comes back as it is.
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

/**
 * The thank-you page of a shop whose offers are on: it shows the
 * after-order offer right under the order confirmation, though the merchant
 * never placed the section (the Offers page is where offers are made). A
 * section the merchant placed, shown or switched off, is theirs and is left
 * as it is. The section draws nothing without an offer for the order.
 */
export function withOfferSection(page: PageConfig): PageConfig {
  if (page.page_id !== "checkout_success" || !Array.isArray(page.sections)) return page;
  if (page.sections.some((s) => s.type === post_purchase_offer.type)) return page;
  const confirmation = page.sections.findIndex((s) => s.type === order_confirmation.type);
  const sections = [...page.sections];
  sections.splice(confirmation + 1, 0, {
    id: "checkout_success-offers",
    type: post_purchase_offer.type,
    enabled: true,
    base: post_purchase_offer.defaultProps,
  });
  return { ...page, sections };
}

/** True when the store fills `pageId` by itself while it has no sections,
 *  so the page previews even when the config does not hold it. */
export function hasDefaultSections(pageId: PageId): boolean {
  return withDefaultSections({ page_id: pageId, sections: [] }).sections.length > 0;
}
