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

import type { Bundle, FindingSettings, PageConfig, PageId, SectionInstance } from "@scheniders/shared";
import { policyKindForPage, withBuiltPolicy } from "@scheniders/shared/policy-pages";
import { getSection } from "./_registry";
import ad_products from "./ad_products";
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
import pdp_related_products from "./pdp_related_products";
import product_bundles from "./product_bundles";
import product_questions from "./product_questions";
import seen_lately from "./seen_lately";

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

/** Sections that already lead on to the rest of the shop: a second row under
 *  one would repeat the same products. */
const LISTS_PRODUCTS: ReadonlySet<string> = new Set(["product_grid", "menu_list"]);

/** The related products as the store places them itself: one quiet row. */
const MORE_PRODUCTS = {
  heading_i18n: { ar: "شوف هم", en: "See these too", ku: "ئەمانەش ببینە" },
  layout: "row",
  limit: 6,
} satisfies (typeof pdp_related_products)["defaultProps"];

/** The id of a section the store placed by itself starts with this. The
 *  editor preview shows it as a stand-in: it has no entry in the config. */
const AUTO_ID = "auto-";

export const isAutoSection = (instance: SectionInstance): boolean => instance.id.startsWith(AUTO_ID);

/**
 * The page with the finding sections the merchant's switches ask for, where
 * he did not place them: the ads shelf and the products seen lately under the
 * home page's opening; the questions, a small row of other products (unless a
 * product grid is already there) and the products seen lately at the end of a
 * product page, the questions before the related products; the products seen
 * lately under the search results. A section he placed, shown or switched
 * off, stays as he left it. Each draws nothing without something to show.
 */
export function withFindingSections(
  page: PageConfig,
  settings: Pick<FindingSettings, "adsShelf" | "seenLately" | "moreProducts" | "questions">,
): PageConfig {
  // An empty page is the merchant's to start; the store does not open it with a shelf.
  if (!Array.isArray(page.sections) || page.sections.length === 0) return page;
  const sections = [...page.sections];
  const place = (def: DefaultSection, at: number): void => {
    if (page.sections.some((s) => s.type === def.type)) return;
    sections.splice(at, 0, {
      id: `${AUTO_ID}${page.page_id}-${def.type}`,
      type: def.type,
      enabled: true,
      base: def.defaultProps,
    });
  };
  // Overlays (sticky bars) close the page; content goes above them.
  const end = (): number => {
    let at = sections.length;
    while (at > 0 && getSection(sections[at - 1].type)?.overlay) at--;
    return at;
  };

  if (page.page_id === "home") {
    const opening = sections.findIndex((s) => s.enabled && getSection(s.type)?.category === "hero");
    const at = (opening < 0 ? 0 : opening) + 1;
    if (settings.seenLately) place(seen_lately, at);
    if (settings.adsShelf) place(ad_products, at);
  } else if (page.page_id === "product") {
    if (settings.questions) {
      const related = sections.findIndex((s) => s.type === "pdp_related_products");
      place(product_questions, related < 0 ? end() : related);
    }
    if (settings.moreProducts && !sections.some((s) => s.enabled && LISTS_PRODUCTS.has(s.type))) {
      place({ type: pdp_related_products.type, defaultProps: MORE_PRODUCTS }, end());
    }
    if (settings.seenLately) place(seen_lately, end());
  } else if (page.page_id === "search") {
    if (settings.seenLately) place(seen_lately, end());
  }
  return { ...page, sections };
}

/**
 * The product page with the shop's offers of this product, when one has its
 * own picture and the merchant placed no section for them: he made the
 * picture to be seen, so it shows without a visit to the editor. It stands
 * before the questions and the other products, and after everything about the
 * product itself. A section he placed, shown or switched off, stays as he
 * left it.
 */
export function withOfferPicture(page: PageConfig, bundles: readonly Bundle[] | undefined, productId: string | undefined): PageConfig {
  if (page.page_id !== "product" || !productId || !Array.isArray(page.sections) || page.sections.length === 0) return page;
  if (page.sections.some((s) => s.type === product_bundles.type)) return page;
  if (!bundles?.some((b) => b.enabled !== false && b.image_url && b.product_ids.includes(productId))) return page;
  const sections = [...page.sections];
  let at = sections.findIndex((s) => s.type === product_questions.type || s.type === pdp_related_products.type || LISTS_PRODUCTS.has(s.type));
  if (at < 0) {
    at = sections.length;
    while (at > 0 && getSection(sections[at - 1].type)?.overlay) at--;
  }
  sections.splice(at, 0, {
    id: `${AUTO_ID}product-${product_bundles.type}`,
    type: product_bundles.type,
    enabled: true,
    base: product_bundles.defaultProps,
  });
  return { ...page, sections };
}

/** True when the store fills `pageId` by itself while it has no sections,
 *  so the page previews even when the config does not hold it. */
export function hasDefaultSections(pageId: PageId): boolean {
  return withDefaultSections({ page_id: pageId, sections: [] }).sections.length > 0;
}
