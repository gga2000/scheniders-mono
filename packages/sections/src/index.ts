// =====================================================================
// Section barrel
// =====================================================================
// Explicit imports — DO NOT switch to `import.meta.glob` or `require.context`.
// Next.js Webpack chokes on glob-style imports inside the app dir, and we
// want the registry populated in a deterministic order anyway.
//
// Importing this file is the side effect that registers every section
// type via `registerSection()` inside each module.
// =====================================================================

import hero_image from "./hero_image";
import trust_strip from "./trust_strip";
import product_grid from "./product_grid";
import faq_accordion from "./faq_accordion";
import newsletter_inline from "./newsletter_inline";

// Hero family
import hero_split from "./hero_split";
import hero_marquee from "./hero_marquee";
import article_index from "./article_index";
import hero_video from "./hero_video";

// Story family
import about_block from "./about_block";
import brand_story from "./brand_story";
import founder_note from "./founder_note";
import press_quotes from "./press_quotes";

// Content family
import testimonials_carousel from "./testimonials_carousel";
import image_gallery from "./image_gallery";
import video_block from "./video_block";
import marquee_strip from "./marquee_strip";
import announcement_bar from "./announcement_bar";

// Conversion family
import promo_banner from "./promo_banner";
import countdown_card from "./countdown_card";
import free_gift_strip from "./free_gift_strip";
import delivery_promise from "./delivery_promise";
import cta_banner from "./cta_banner";

// PDP-specific page sections
import pdp_gallery from "./pdp_gallery";
import pdp_buy_box from "./pdp_buy_box";
import pdp_info_block from "./pdp_info_block";
import pdp_info_tabs from "./pdp_info_tabs";
import pdp_variants from "./pdp_variants";
import pdp_add_to_cart from "./pdp_add_to_cart";
import pdp_related_products from "./pdp_related_products";
import product_reviews from "./product_reviews";
import product_bundles from "./product_bundles";

// Cart / checkout / track page sections
import cart_line_items from "./cart_line_items";
import cart_summary from "./cart_summary";
import checkout_form from "./checkout_form";
import checkout_order_summary from "./checkout_order_summary";
import track_order_lookup from "./track_order_lookup";
import order_tracker from "./order_tracker";
import order_confirmation from "./order_confirmation";

// Content variety
import category_grid from "./category_grid";
import feature_grid from "./feature_grid";
import numbers_stat_strip from "./numbers_stat_strip";
import instagram_grid from "./instagram_grid";
import accordion_richtext from "./accordion_richtext";
import html_embed from "./html_embed";
import logo_strip from "./logo_strip";
import search_results_grid from "./search_results_grid";
import policy_content from "./policy_content";

// Conversion overlays / sticky
import exit_intent_offer from "./exit_intent_offer";
import sticky_cta_bar from "./sticky_cta_bar";

// Global chrome (live in globals.header / globals.footer)
import site_header from "./site_header";
import site_footer from "./site_footer";

// Signature family (funnel-style storefront: floating hero card, static
// badge/testimonial bands, split FAQ, inline COD order box)
import hero_card_float from "./hero_card_float";
import trust_badge_row from "./trust_badge_row";
import category_spotlight_pair from "./category_spotlight_pair";
import collection_trio from "./collection_trio";
import testimonial_cards from "./testimonial_cards";
import pillars_grid from "./pillars_grid";
import about_spotlight from "./about_spotlight";
import faq_contact_split from "./faq_contact_split";
import countdown_announcement from "./countdown_announcement";
import pdp_direct_order from "./pdp_direct_order";
import post_purchase_offer from "./post_purchase_offer";
import product_attributes from "./product_attributes";
import product_finder from "./product_finder";
import search_bar_live from "./search_bar_live";
import cart_bar from "./cart_bar";
import hero_color_field from "./hero_color_field";
import need_tiles from "./need_tiles";
import usage_steps from "./usage_steps";
import hero_stories from "./hero_stories";
import shop_the_look from "./shop_the_look";
import delivery_when from "./delivery_when";
import menu_list from "./menu_list";
import box_builder from "./box_builder";
import hero_menu from "./hero_menu";
import fit_preview from "./fit_preview";
import order_timeline from "./order_timeline";
import ask_pill from "./ask_pill";
import ad_products from "./ad_products";
import seen_lately from "./seen_lately";
import product_questions from "./product_questions";
import occasion_picker from "./occasion_picker";
import gift_flow from "./gift_flow";
import age_picker from "./age_picker";
import age_grid from "./age_grid";
import kids_buy from "./kids_buy";
import booking_hero from "./booking_hero";
import service_picker from "./service_picker";
import staff_picker from "./staff_picker";
import booking_slots from "./booking_slots";
import booking_info from "./booking_info";
import booking_bar from "./booking_bar";
import booking_service from "./booking_service";

// One Product family (single-product funnel: colour block, pinned story)
import hero_color_block from "./hero_color_block";
import scroll_story from "./scroll_story";

// The looks' own sections (one store template each; see looks/types)
import { LOOK_SECTIONS } from "./looks/sections";

export {
  getSection,
  listSections,
  pageNeedsProductAttributes,
  pageNeedsFullCatalogue,
  pageNeedsReviews,
  pagePicks,
  registerSection,
} from "./_registry";
export type {
  SectionDefinition,
  SectionNeeds,
  SectionRenderContext,
  ShopShelves,
  AnySectionDefinition,
} from "./_types";
export type {
  Tenant,
  SectionTenant,
  SectionTenantContact,
  Product,
  ProductVariant,
  ProductOptionSummary,
  VariantSummary,
  Category,
} from "./types";
export { toSectionTenant } from "./helpers/section-tenant";
/** Lets a page emit structured data for the exact products a grid renders. */
export { selectProducts } from "./product_grid";
/** A page with no sections that the store fills: the built policy, the
 *  default checkout, cart, tracking and thank-you sections, and the store's
 *  own questions on the contact and FAQ pages. */
export { withDefaultSections, hasDefaultSections, isAutoSection, withFindingSections, withOfferPicture, withOfferSection } from "./default-pages";
/** Lets a page emit FAQ structured data for the answers its FAQ shows,
 *  decided by the settings the sections read them with. */
export { shownFaqItems, type FaqItemText, type ShownFaqItem } from "./helpers/faq-items";
export { promiseSettingsOf } from "./helpers/promise-settings";

/** All built-in section definitions, in registration order. */
export const BUILTIN_SECTIONS = [
  hero_image,
  trust_strip,
  product_grid,
  faq_accordion,
  newsletter_inline,
  hero_split,
  hero_marquee,
  article_index,
  hero_video,
  about_block,
  brand_story,
  founder_note,
  press_quotes,
  testimonials_carousel,
  image_gallery,
  video_block,
  marquee_strip,
  announcement_bar,
  promo_banner,
  countdown_card,
  free_gift_strip,
  delivery_promise,
  cta_banner,
  pdp_gallery,
  pdp_buy_box,
  pdp_info_block,
  pdp_info_tabs,
  pdp_variants,
  pdp_add_to_cart,
  pdp_related_products,
  product_reviews,
  product_bundles,
  cart_line_items,
  cart_summary,
  checkout_form,
  checkout_order_summary,
  track_order_lookup,
  order_tracker,
  order_confirmation,
  category_grid,
  feature_grid,
  numbers_stat_strip,
  instagram_grid,
  accordion_richtext,
  html_embed,
  logo_strip,
  search_results_grid,
  policy_content,
  exit_intent_offer,
  sticky_cta_bar,
  site_header,
  site_footer,
  hero_card_float,
  trust_badge_row,
  category_spotlight_pair,
  collection_trio,
  testimonial_cards,
  pillars_grid,
  about_spotlight,
  faq_contact_split,
  countdown_announcement,
  pdp_direct_order,
  post_purchase_offer,
  product_attributes,
  product_finder,
  hero_color_block,
  scroll_story,
  search_bar_live,
  cart_bar,
  hero_color_field,
  need_tiles,
  usage_steps,
  hero_stories,
  shop_the_look,
  delivery_when,
  menu_list,
  box_builder,
  hero_menu,
  fit_preview,
  order_timeline,
  ask_pill,
  ad_products,
  seen_lately,
  product_questions,
  occasion_picker,
  gift_flow,
  age_picker,
  age_grid,
  kids_buy,
  booking_hero,
  service_picker,
  staff_picker,
  booking_slots,
  booking_info,
  booking_bar,
  booking_service,
  ...LOOK_SECTIONS,
];

export { RenderSection, RenderPage, pageContexts, pageRuntime, shownSections } from "./RenderSection";
export { parseSectionProps } from "./_parse-props";
export { setFunnelSink, type FunnelEvent, type FunnelEventType } from "./helpers/pixels";
