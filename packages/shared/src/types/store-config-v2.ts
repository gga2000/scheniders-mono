// =====================================================================
// Store Config v2 — Schneiders Builder
// =====================================================================
// The v2 data model. Lives alongside the legacy `StoreConfig` until all
// tenants are migrated (see migration script + dual-write window).
//
// Design principles:
//  1. Everything is a *section instance* on a *page*. No top-level
//     "hero" / "about" / "trust" — those are section types.
//  2. Every section supports *variants* — conditional overrides keyed
//     on locale / breakpoint / time / segment / experiment / governorate
//     / product / category / page. ONE primitive powers 11 features.
//  3. Brand kit is a single source of truth. Visual fields elsewhere
//     reference brand-kit tokens, not raw values.
//  4. Multi-locale is baked into every text field via the `I18nString`
//     helper. Storefront resolves at render time.
// =====================================================================

import type { GovernorateCode } from "../governorates";
import type { StoreGiftWrapConfig, StoreSizeChartsConfig } from "../kids";
import type { StoreBookingConfig } from "../booking";
import type { DiscountCode } from "./discount-code";

/** The largest cap a code can have: create_storefront_order takes up to nine
 *  digits and refuses anything bigger, which would fail every order. */
export const DISCOUNT_MAX_USES = 999_999_999;

/** The longest code (trimmed) a store can save: create_storefront_order
 *  refuses a longer one, which would fail every checkout that uses it. */
export const DISCOUNT_CODE_MAX_LENGTH = 64;

/* ─────────────────────────────────────────────────────────────────── */
/* Locale & i18n                                                       */
/* ─────────────────────────────────────────────────────────────────── */

export type LocaleCode = "ar" | "en" | "ku";

export const SUPPORTED_LOCALES: LocaleCode[] = ["ar", "en", "ku"];

export const LOCALE_LABELS: Record<LocaleCode, string> = {
  ar: "العربية",
  en: "English",
  ku: "کوردی",
};

/**
 * A localized string. At least `en` is required by convention; other
 * locales fall back to `en` if unset, then to an empty string.
 */
export type I18nString = Partial<Record<LocaleCode, string>>;

// Per-locale fallback chains. Iraq market: Kurdish falls back to Arabic before
// English, and Arabic to English. (The old code sent `ku` straight to `en`,
// skipping Arabic.)
const LOCALE_FALLBACKS: Record<LocaleCode, readonly LocaleCode[]> = {
  ar: ["ar", "en"],
  ku: ["ku", "ar", "en"],
  en: ["en", "ar"],
};

/** Helper: resolve a localized string against a runtime locale. */
export function resolveI18n(
  s: I18nString | string | undefined,
  locale: LocaleCode,
): string {
  if (typeof s === "string") return s;
  if (!s) return "";
  // Walk the locale's fallback chain, skipping empty/whitespace values so a
  // blank `{ en: "" }` falls through to a populated locale instead of rendering
  // nothing.
  for (const loc of LOCALE_FALLBACKS[locale]) {
    const v = s[loc];
    if (v && v.trim()) return v;
  }
  // Last resort: any non-empty value (covers a locale outside the chain).
  const any = Object.values(s).find((v) => typeof v === "string" && v.trim());
  return any ?? "";
}

/* ─────────────────────────────────────────────────────────────────── */
/* Pages                                                                */
/* ─────────────────────────────────────────────────────────────────── */

export type PageId =
  | "home"
  | "category"
  | "product"
  | "search"
  | "cart"
  | "checkout"
  | "checkout_success"
  | "track"
  | "about"
  | "faq"
  | "contact"
  | "policy_shipping"
  | "policy_returns"
  | "policy_privacy"
  | "policy_terms"
  | "not_found";

export interface PageConfig {
  page_id: PageId;
  /** Ordered, draggable. */
  sections: SectionInstance[];
  meta?: PageMeta;
}

export interface PageMeta {
  title?: I18nString;
  description?: I18nString;
  og_image_url?: string;
  noindex?: boolean;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Variants — the polymorphic feature engine                            */
/* ─────────────────────────────────────────────────────────────────── */

export type Breakpoint = "mobile" | "tablet" | "desktop";

export type VariantCondition =
  | { kind: "locale"; values: LocaleCode[] }
  | { kind: "breakpoint"; values: Breakpoint[] }
  | { kind: "time_window"; start_iso: string; end_iso?: string; timezone?: string }
  | { kind: "ab_test"; experiment_id: string; arm: string }
  | { kind: "audience"; segment_id: string }
  | { kind: "governorate"; values: GovernorateCode[] }
  | { kind: "product"; product_ids: string[] }
  | { kind: "category"; category_ids: string[] }
  | { kind: "page"; values: PageId[] };

/**
 * A conditional override of a section's props. ALL conditions must
 * match for the variant to apply. Higher priority wins ties.
 */
export interface Variant {
  id: string;
  /** Human label shown in the editor (e.g. "Arabic", "Mobile", "VIP"). */
  label: string;
  conditions: VariantCondition[];
  /** Partial override of base props — deep merged. */
  override: Record<string, unknown>;
  priority: number;
  /** Allow merchants to temporarily disable without deleting. */
  enabled?: boolean;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Section instances                                                    */
/* ─────────────────────────────────────────────────────────────────── */

/**
 * Per-section visibility rule. A subset of the variant condition union —
 * audience, geo, schedule, locale, breakpoint, page targeting. ALL rules
 * must match for the section to render. Reuses `VariantCondition` so the
 * editor UI and runtime semantics stay aligned with the variant SDK.
 */
export type VisibilityRule = Extract<
  VariantCondition,
  | { kind: "locale" }
  | { kind: "breakpoint" }
  | { kind: "time_window" }
  | { kind: "audience" }
  | { kind: "governorate" }
  | { kind: "page" }
>;

/**
 * A concrete instance of a section type on a specific page.
 * The `type` field references a section in the registry; the registry
 * provides the Zod schema, default props, and React render function.
 */
export interface SectionInstance {
  /** Stable id (uuid) — used by variants, drag-drop, click-to-edit. */
  id: string;
  /** Registered section type (e.g. "hero_image", "trust_strip"). */
  type: string;
  enabled: boolean;
  /** Base props matching the section's Zod schema. */
  base: Record<string, unknown>;
  variants?: Variant[];
  /** Optional human label for the editor outline. */
  label?: string;
  /**
   * Optional conditional-visibility rules. ALL rules must match the
   * runtime context for the section to render. When omitted the section
   * is always visible (subject only to `enabled` and variant overrides).
   */
  visibility?: VisibilityRule[];
  /**
   * Optional outer spacing applied as `marginTop` / `marginBottom` on
   * the section wrapper at render time. Driven by the in-preview
   * spacing handles. Values are pixels; both are clamped to [0, 200]
   * in the editor. Undefined means "no extra spacing" — the section
   * renders with whatever internal padding it has.
   */
  spacing?: { top_px?: number; bottom_px?: number };
}

/* ─────────────────────────────────────────────────────────────────── */
/* Brand kit — single source of truth for visual identity               */
/* ─────────────────────────────────────────────────────────────────── */

export interface BrandKit {
  identity: BrandIdentity;
  colors: BrandColors;
  typography: BrandTypography;
  shape: BrandShape;
  motion: BrandMotion;
  voice: BrandVoice;
}

export interface BrandIdentity {
  name?: string;
  tagline?: I18nString;
  logo_url?: string;
  favicon_url?: string;
  og_image_url?: string;
}

export interface BrandColors {
  /** Hex (#rrggbb). */
  primary: string;
  secondary: string;
  accent: string;
  surface: string;
  surface_alt: string;
  ink: string;
  success: string;
  danger: string;
}

export type GoogleFontName = string;

export interface BrandTypography {
  display: GoogleFontName;
  body: GoogleFontName;
  /**
   * Optional Arabic-script pairing ([D3]). Latin display faces have no
   * Arabic glyphs; when set, Arabic/Kurdish pages render headlines/body
   * in these faces instead of an arbitrary system fallback.
   */
  display_ar?: GoogleFontName;
  body_ar?: GoogleFontName;
  scale: "compact" | "comfortable" | "spacious";
}

export interface BrandShape {
  radius: "none" | "soft" | "round" | "pill";
  border_thickness: "none" | "thin" | "thick" | "chunky";
  shadow_style: "flat" | "soft" | "hard-offset" | "elevated";
  rotation_intensity: "none" | "subtle" | "playful" | "wild";
  /** Where the main colour is nearly the page's own (a yellow shop in a
   *  yellow look), buttons filled with it are gone from the page:
   *  "stand_out" fills them with the ink there. Absent = always the main
   *  colour. */
  button_fill?: "stand_out";
}

export interface BrandMotion {
  enabled: boolean;
  speed: "slow" | "normal" | "snappy";
}

export interface BrandVoice {
  formality: "formal" | "casual" | "playful" | "luxe";
  notes?: I18nString;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Globals — header, footer, promo bar (rendered on every page)         */
/* ─────────────────────────────────────────────────────────────────── */

export interface GlobalSections {
  header?: SectionInstance;
  footer?: SectionInstance;
  promo_bar?: SectionInstance;
  sticky_bottom_bar?: SectionInstance;
  newsletter_popup?: SectionInstance;
  analytics_pixels?: SectionInstance;
}

/**
 * The id of the built-in section a site-wide slot shows while the store has
 * none of its own there (the default header and footer). The storefront
 * renders it under this id, the editor selects and edits it by it, and a
 * health fix that opens that part names it.
 */
export function defaultGlobalSectionId(slot: keyof GlobalSections): string {
  return `__default_${slot}__`;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Experiments (A/B testing)                                            */
/* ─────────────────────────────────────────────────────────────────── */

export interface ExperimentArm {
  id: string;
  label: string;
  traffic_pct: number; // 0–100, sums to 100 across arms
}

export interface Experiment {
  id: string;
  name: string;
  status: "draft" | "running" | "paused" | "completed";
  starts_at?: string;
  ends_at?: string;
  primary_metric: "orders" | "add_to_cart" | "click_through" | "revenue";
  arms: ExperimentArm[];
}

/* ─────────────────────────────────────────────────────────────────── */
/* Audience segments                                                    */
/* ─────────────────────────────────────────────────────────────────── */

export type SegmentRule =
  | { kind: "first_visit"; within_minutes?: number }
  | { kind: "returning_visitor" }
  | { kind: "has_ordered_before" }
  | { kind: "cart_total"; op: ">=" | "<="; value_iqd: number }
  | { kind: "abandoned_cart"; minutes_since: number }
  | { kind: "governorate"; values: GovernorateCode[] }
  | { kind: "traffic_source"; values: Array<"meta" | "tiktok" | "google" | "whatsapp" | "direct"> }
  | { kind: "device"; values: Breakpoint[] };

export interface AudienceSegment {
  id: string;
  name: string;
  description?: string;
  rules: SegmentRule[];
  /** Match logic across rules. */
  combine: "all" | "any";
}

/* ─────────────────────────────────────────────────────────────────── */
/* Scheduled changes (top-level view of all time_window variants)       */
/* ─────────────────────────────────────────────────────────────────── */

export interface ScheduledChange {
  id: string;
  label: string;
  starts_at_iso: string;
  ends_at_iso?: string;
  timezone: string;
  /** References specific (page_id, section_id, variant_id) tuples. */
  targets: Array<{ page_id: PageId; section_id: string; variant_id: string }>;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Version history                                                      */
/* ─────────────────────────────────────────────────────────────────── */

export interface NamedSnapshot {
  id: string;
  label: string;
  created_at: string;
  created_by: string;
  author_name: string;
  diff_summary?: { added: number; removed: number; changed: number };
}

/* ─────────────────────────────────────────────────────────────────── */
/* Commerce config — V1 business fields ported forward                  */
/* ─────────────────────────────────────────────────────────────────── */

/** Per-governorate COD delivery rate. */
export interface GovernorateShippingRate {
  /** Flat delivery fee (IQD). */
  fee_iqd: number;
  /** Subtotal (IQD) at/above which delivery is free here. Omit / 0 = never free. */
  free_threshold_iqd?: number;
  /** Optional ETA shown to the customer. */
  eta_hours?: number;
}

/**
 * Per-governorate shipping engine. `rates` overrides specific governorates;
 * `default_rate` is the fallback for the rest. A governorate with neither, or
 * every governorate when the whole config is absent, pays the platform's
 * flat fee, free over its threshold (deliveryCharge; back-compat). The
 * delivery screen never saves rates without a default fee.
 * (Named with the `Governorate` prefix to avoid clashing with the legacy V1
 * `ShippingConfig` in store-config.ts.)
 */
export interface GovernorateShippingConfig {
  rates?: Partial<Record<GovernorateCode, GovernorateShippingRate>>;
  default_rate?: GovernorateShippingRate;
}

export interface StoreCommerceConfig {
  whatsapp_number?: string;
  enable_whatsapp_order?: boolean;
  /** prefilled WhatsApp message templates (from legacy schneiders.whatsapp_templates) */
  whatsapp_templates?: { order_confirm?: I18nString; product_inquiry?: I18nString };
  socials?: { instagram?: string; facebook?: string; tiktok?: string; email?: string };
  returns_policy?: {
    window_days?: number;
    /**
     * The shopper may open the parcel and check it before paying the
     * courier. Rendered wherever merchant commitments appear (PDP order
     * form, delivery promise). Off unless the merchant says so — this is a
     * promise made at the door, never assumed.
     */
    inspect_before_paying?: boolean;
  };
  delivery_promise?: {
    baghdad_hours?: number;
    provinces_hours?: number;
    governorates_covered?: number;
    /** Governorates that take longer or shorter than the two times above, by
     *  governorate code, in hours. Read by `governorateDeliveryHours`. */
    by_governorate?: Record<string, number>;
  };
  /** Late roads (a pilgrimage, rain, a closed road): which governorates, how
   *  many days later, and the day each ends by itself. Stored as the merchant
   *  wrote them; read through `withRoadNow` (road-notice). */
  road_notices?: StoreRoadNotice[];
  /** Never stored: the notices in force at the moment of the render, put here
   *  by `withRoadNow`. Every delivery time of the store counts them. */
  road_now?: ActiveRoadNotice[];
  /** Per-governorate shipping rates (EC2/EC16 engine). */
  shipping?: GovernorateShippingConfig;
  /** Coupon / discount codes. */
  discounts?: DiscountCode[];
  /** Abandoned-cart WhatsApp recovery (opt-in per tenant). */
  cart_recovery?: CartRecoveryConfig;
  /** "Frequently bought together" bundles (AOV upsell). */
  bundles?: Bundle[];
  /** Points-based loyalty program (opt-in per tenant). */
  loyalty?: LoyaltyConfig;
  /** Free gift above a spending threshold (opt-in per tenant). */
  free_gift?: FreeGiftRewardConfig;
  /** Referral program: a friend's discount + the referrer's points (opt-in). */
  referral?: ReferralConfig;
  /** Per-stage copy for the order tracker. Missing stages use the shipped defaults. */
  order_status_narratives?: Partial<Record<CustomerOrderStage, OrderStatusNarrative>>;
  /** Who contacts the buyer after an order, and when (the "who contacts
   *  you" line). Absent = no line anywhere. */
  contact?: StoreContactConfig;
  /** The days and times a local seller delivers (Menu template). Read by
   *  `parseDeliverySchedule`; off unless enabled. */
  delivery_schedule?: StoreDeliveryScheduleConfig;
  /** Gift wrap per line (Kids template). Read by `giftWrapPrice`; off unless enabled. */
  gift_wrap?: StoreGiftWrapConfig;
  /** Age → size charts for suggesting a size (Kids template). Read by
   *  `activeSizeCharts`; nothing shows until the merchant reviews them. */
  size_charts?: StoreSizeChartsConfig;
  /** Booking template (T10): opening hours and booking rules. No hours, no
   *  times offered. */
  booking?: StoreBookingConfig;
  /**
   * One-product store: the store's home address renders this product's page
   * (the product page stack, same URL, no redirect), so an ad that links to
   * the domain lands on the offer. Absent, or a product that is no longer
   * visible, = the normal home page.
   */
  single_product_id?: string;
  /** The parts that help a shopper find a product and ask about it. Read by
   *  `findingSettings`, which holds what an unset switch means. */
  finding?: StoreFindingConfig;
}

export interface StoreFindingConfig {
  /** «شفته بالإعلان؟»: the products now running in the shop's ads. */
  ads_shelf?: boolean;
  /** Products the merchant adds to that shelf by hand (an ad the Meta link
   *  cannot see, such as TikTok), shown first. */
  ads_products?: string[];
  /** «شفتها قبل شوية»: the products this phone opened lately. */
  seen_lately?: boolean;
  /** «شوف هم»: a small row of other products at the end of a product page. */
  more_products?: boolean;
  /** An empty search takes a request instead of ending there. */
  wishes?: boolean;
  /** Questions and the shop's answers on the product page. */
  questions?: boolean;
  /** «اطلبوا سوا»: a shopper's cart can become one basket several people fill. */
  group_basket?: boolean;
  /** «نفس الطلب مرة ثانية»: a shopper who ordered from this phone can order the same again. */
  reorder?: boolean;
}

/** One delivery window: the weekdays it runs and its hours, 24-hour. */
export interface DeliveryWindow {
  /** Stable id, so a saved choice survives the merchant reordering windows. */
  id: string;
  days: ContactWeekday[];
  /** "HH:mm", before `to` (no overnight windows). */
  from: string;
  to: string;
}

/** One late road as the merchant wrote it (commerce.road_notices). */
export interface StoreRoadNotice {
  id: string;
  /** Off keeps it for next time without showing it. */
  enabled?: boolean;
  /** Governorate codes ("KE", "NA"). */
  governorates: string[];
  /** The reason, in the shop's words; empty says only that delivery is later. */
  text_i18n?: I18nString;
  /** Days added to the delivery time, 1 to 14. */
  delay_days: number;
  /** "YYYY-MM-DD", Baghdad. First day; absent = right away. */
  from?: string;
  /** "YYYY-MM-DD", Baghdad. Last day, included. A notice without one never
   *  runs, so none is ever forgotten on. */
  until?: string;
}

/** A notice in force now: checked, with only real governorates. */
export interface ActiveRoadNotice {
  id: string;
  governorates: string[];
  text_i18n: I18nString;
  delay_days: number;
  until: string;
}

export interface StoreDeliveryScheduleConfig {
  /** Off unless the merchant turns it on. */
  enabled?: boolean;
  windows?: DeliveryWindow[];
  /** "HH:mm": after this, today is not offered. Absent = a window is open
   *  for today until it starts. */
  same_day_cutoff?: string;
  /** "YYYY-MM-DD" dates the store does not deliver (holidays, a day off). */
  closed_dates?: string[];
  /** How many days ahead the shopper may choose, today included. Default 3. */
  days_ahead?: number;
}


/** Weekday codes for call hours, Sunday first (matches `Date#getUTCDay`). */
export type ContactWeekday = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";

/**
 * When the store's team calls buyers to confirm orders. Wall-clock hours in
 * `tz`; `from` is strictly before `to` (no overnight windows). A malformed
 * block is ignored and the line names the channel only — it never guesses.
 */
export interface StoreCallHours {
  days: ContactWeekday[];
  /** "HH:mm", 24-hour. */
  from: string;
  /** "HH:mm", 24-hour, after `from`. */
  to: string;
  /** IANA zone; absent = Asia/Baghdad. */
  tz?: string;
}

/**
 * The structured contact promise shown under the order button and on the
 * thank-you card. `call_number` must be an Iraqi mobile: it is the number
 * the buyer is told to answer, so a malformed one hides the line instead
 * of printing a number nobody calls from.
 */
export interface StoreContactConfig {
  call_number?: string;
  call_hours?: StoreCallHours;
  /** The store sends the instant WhatsApp confirmation for storefront
   *  orders, so the line may announce it. Off unless set. */
  whatsapp_confirm?: boolean;
  /** The store's name as the buyer should save and recognise it (the
   *  vCard contact, «رد {store}»). Absent = `tenants.business_name`. */
  name_i18n?: I18nString;
}

/**
 * Free gift above a spending threshold. Off unless the merchant has both
 * enabled it AND chosen a product: a threshold with no gift behind it is a
 * promise the checkout cannot keep.
 *
 * Named apart from the legacy V1 `FreeGiftConfig` in store-config.ts, which
 * carries a threshold and a label but no product — which is why it never
 * delivered a gift either.
 */
export interface FreeGiftRewardConfig {
  enabled?: boolean;
  /** The product added to the order, at no charge. */
  product_id?: string;
  /** Item subtotal (IQD) at or above which the gift is added. */
  threshold_iqd?: number;
}

/**
 * Referral program. A shopper who ordered gets a code; a friend using it on
 * their FIRST order gets `friend_discount_pct` off, and the referrer is
 * credited `referrer_points` when that order is delivered (via the loyalty
 * ledger, so loyalty must be on for the referrer side to mean anything).
 */
export interface ReferralConfig {
  /** Off by default — merchant must opt in. */
  enabled?: boolean;
  /** Friend's discount on their first order, 0–100 %. */
  friend_discount_pct?: number;
  /** Cap (IQD) on that discount. */
  friend_max_discount_iqd?: number;
  /** Points credited to the referrer when the friend's order is delivered. */
  referrer_points?: number;
}

/**
 * What a shopper sees when they look up an order in a given customer-facing
 * stage. Every string is merchant-editable; the shipped defaults are Iraqi
 * dialect and assume the WhatsApp-confirmation flow. `{contact}` in any
 * string is replaced with the tenant's contact number — never hardcoded.
 */
export interface OrderStatusNarrative {
  title_i18n?: I18nString;
  body_i18n?: I18nString;
  /** What happens next, or what the shopper should do. */
  next_i18n?: I18nString;
  cta?: {
    kind: "whatsapp" | "phone" | "link" | "review" | "reorder";
    label_i18n?: I18nString;
    /** Path for `link`; ignored for the other kinds, which resolve their own target. */
    value?: string;
  };
}

/**
 * Customer-facing stages. Deliberately NOT the internal order status: the
 * public lookup maps the 13 internal statuses down to these so anon never
 * learns operational state, and the merchant edits copy per stage.
 * `returning` is a parcel the customer did not take; `pickup` is a return
 * order, the courier coming to take a piece back.
 */
export type CustomerOrderStage =
  | "placed"
  | "awaiting_confirmation"
  | "confirmed"
  | "shipped"
  | "delivered"
  | "no_response"
  | "on_hold"
  | "cancelled"
  | "returning"
  | "pickup"
  | "refunded";

export interface LoyaltyConfig {
  /** Off by default — merchant must opt in. */
  enabled?: boolean;
  /** Points earned per 1 IQD spent (e.g. 0.001 = 1 point per 1,000 IQD). */
  earn_per_iqd?: number;
  /** IQD value of one point on redemption (e.g. 1 = 1 point → 1 IQD off). */
  redeem_value_iqd?: number;
  /** Minimum points balance required before any redemption. */
  min_redeem_points?: number;
  /** Cap redemption to this % of the order subtotal (0–100). */
  max_redeem_pct?: number;
}

export interface Bundle {
  id: string;
  name?: I18nString;
  /** Products that must ALL be in the cart for the bundle to apply. */
  product_ids: string[];
  /** Discount kind applied to the bundle's combined item subtotal. */
  kind: "percent" | "fixed";
  value: number;
  enabled?: boolean;
}

export interface CartRecoveryConfig {
  /** Off by default — the merchant must opt in before any nudge is sent. */
  enabled?: boolean;
  /** Idle minutes after the last checkout activity before the nudge (5–1440). */
  delay_minutes?: number;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Root config                                                          */
/* ─────────────────────────────────────────────────────────────────── */

export interface StoreConfigV2 {
  schema_version: 2;
  /** Single source of truth for visual identity. */
  brand_kit: BrandKit;
  /** Per-page section trees. Order in array is the visual order. */
  pages: PageConfig[];
  /** Header / footer / promo bar / popup / pixels — shared across pages. */
  globals: GlobalSections;
  /** A/B tests. */
  experiments: Experiment[];
  /** Audience segments referenced by variants. */
  segments: AudienceSegment[];
  /** Future-dated changes (also implicit in variants — this is the index). */
  schedules: ScheduledChange[];
  /** Default locale used when visitor's locale is unsupported. */
  default_locale: LocaleCode;
  /** Locales the store actively supports. */
  enabled_locales: LocaleCode[];
  /** V1 business fields: WhatsApp, socials, returns policy, delivery promise. */
  commerce?: StoreCommerceConfig;   // NEW
  /** Merchant-supplied CSS injected into the storefront <head>. */
  custom_css?: string;              // NEW
  /** URL redirects (e.g. after a slug change) — see RedirectRule. */
  redirects?: RedirectRule[];       // NEW
  /** Merchant-authored custom pages, served at /s/<tenant>/p/<slug>. */
  custom_pages?: CustomPage[];      // NEW
  /**
   * What the store was seeded from: a visual direction × a content pack,
   * at a template version. Lets the platform offer upgrades later and tell
   * a merchant which look and niche their store started as. Absent on
   * stores seeded before this existed.
   */
  template?: StoreTemplateStamp;
}

export interface StoreTemplateStamp {
  direction_id: string;
  pack_id?: string;
  /** Version of the direction the stacks were seeded from. */
  version: number;
  /** ISO timestamp of the seed. */
  applied_at?: string;
  /**
   * "signup": the default look every new store is published with, so its
   * address is never blank. The merchant has not run onboarding yet; the
   * wizard may still seed over it (seed_store_config_v2_draft). The
   * merchant's own publish drops it (publish_store_config_v2).
   */
  source?: "signup";
  /**
   * The shop wrote every word itself before it took a look of ours, so words
   * of ours that it uses are its own too (a later change of look keeps them).
   */
  own_words?: true;
}

/**
 * A single URL redirect. Source/destination are tenant-relative paths with a
 * leading slash (e.g. `/products/old-slug` → `/products/new-slug`); `to` may
 * also be an absolute URL. Used to keep inbound ad/WhatsApp/search links alive
 * when a slug changes.
 */
export interface RedirectRule {
  /** Tenant-relative source path, leading slash. */
  from: string;
  /** Destination — tenant-relative path or absolute URL. */
  to: string;
  /** 308 permanent (default) vs 307 temporary. */
  permanent?: boolean;
}

/**
 * Marks a custom page as a dated article — a guide, a how-to, a story.
 *
 * A custom page is already a full authored page: sections, SEO meta, its own
 * URL. What an article needs on top is the handful of facts a *list* of them
 * needs — when it was published, what it looks like, and what it is about —
 * so guides can be shown newest-first somewhere else on the store. Everything
 * here is optional, and the block itself is optional, so a page that is not
 * an article carries nothing and behaves exactly as it did.
 */
export interface ArticleMeta {
  /**
   * ISO date. A date in the future means "not yet published": the article
   * keeps its URL but stays out of every list until then, which makes
   * scheduling a guide free rather than a feature to build later.
   */
  published_at?: string;
  /** Short summary for the listing card. Falls back to the page's SEO description. */
  excerpt?: I18nString;
  /** Listing card image. Falls back to the page's OG image. */
  cover_url?: string;
  /** Byline. Rendered only when set — never invented from the store name. */
  author?: string;
}

/**
 * A merchant-authored custom page (campaign / landing / lookbook). Served at
 * `/s/<tenant>/p/<slug>`. Unlike the fixed system pages, custom pages have a
 * stable id + a URL slug; otherwise they reuse the same section + meta model.
 */
export interface CustomPage {
  /** Stable id (React keys / reorder). */
  id: string;
  /** URL slug, unique per tenant (kebab-case). */
  slug: string;
  /** Editor + navigation label. */
  title?: I18nString;
  /** Section tree — same model as system pages. */
  sections: SectionInstance[];
  /** Per-page SEO. */
  meta?: PageMeta;
  /** Hidden = not served (404) without deleting. */
  hidden?: boolean;
  /** Present when this page is a dated article. Absent for an ordinary page. */
  article?: ArticleMeta;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Runtime context — what the storefront knows about the current visit  */
/* ─────────────────────────────────────────────────────────────────── */

export interface RuntimeContext {
  /**
   * Currently rendering page. A system PageId, or a custom page's slug (custom
   * pages have a non-enum identity). Page-conditioned variants only ever target
   * system PageIds, so a custom slug simply matches none — see the resolver.
   */
  page_id: PageId | (string & {});
  /** Current breakpoint at render time (server SSR uses "mobile" default). */
  breakpoint: Breakpoint;
  /** Negotiated locale. */
  locale: LocaleCode;
  /** Visitor's audience segments (subset matched at request time). */
  audience_segments: string[];
  /** A/B test arm assignments (experiment_id → arm). */
  ab_test_arms: Record<string, string>;
  /** Visitor's governorate if known (geo-IP or cart address). */
  governorate?: GovernorateCode;
  /** Current product/category if applicable. */
  product_id?: string;
  category_id?: string;
  /**
   * Order number the shopper just placed (thank-you page `?order=`). Read by
   * `order_confirmation`; absent everywhere else.
   */
  order_number?: string;
  /**
   * Server-side search query (search page `?q=`, trimmed). Read by
   * `search_results_grid` so results are filtered in the SSR pass instead of
   * after hydration.
   */
  search_query?: string;
  /**
   * The types of the sections shown on this page, set by the page renderer,
   * so a section can tell what sits beside it before the browser runs: the
   * add-to-cart button leaves out its own option list when a variant
   * picker is on the page, instead of drawing it until the picker loads.
   */
  page_section_types?: string[];
  /** Current server time — used for time_window matching. */
  now: Date;
}
