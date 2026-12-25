/**
 * Section-system types.
 *
 * The package was extracted from `apps/storefront/sections/` where it
 * referenced `apps/storefront/lib/types.ts` directly. To stay app-agnostic
 * (so the platform's Builder v2 can render sections inline), we anchor
 * onto the BASE types in `@scheniders/shared` and additively declare the
 * fields that sections actually read. Storefront- or platform-only fields
 * stay optional so neither app has to lie about its data shape.
 */

import type {
  BaseTenant,
  BaseProduct,
  PlacedPart,
  PriceTier,
  OrderBumpOffer,
  ResolvedProductAttribute,
  BaseProductVariant,
  Category,
  PieceSize,
  GiftOccasionId,
  ProductReview,
  RichBlock,
  ShownClip,
  StoreConfigV2,
  LiveOffers,
} from "@scheniders/shared";

export type { Category } from "@scheniders/shared";

/** Contact numbers a section may read off the tenant's legacy
 *  `store_config` (the universal WhatsApp/phone set in the store builder). */
export interface SectionTenantContact {
  whatsapp_number?: string | null;
  phone_number?: string | null;
}

/**
 * Tenant as sections see it: `BaseTenant` plus the two config slices a
 * built-in section (or a helper it calls) actually reads. This is the
 * shape `toSectionTenant()` produces — the storefront prunes its full
 * tenant row to it before handing it to `RenderPage`, so nothing beyond
 * these fields is serialised into the RSC payload for client sections.
 * See `helpers/section-tenant.ts` for the field-by-field reader list.
 * Never `plan` or `settings`: they are the merchant's private data.
 */
export interface SectionTenant extends Omit<BaseTenant, "plan" | "settings"> {
  store_config?: { contact?: SectionTenantContact | null } | null;
  store_config_v2?: Pick<StoreConfigV2, "commerce" | "enabled_locales"> | null;
  /** The shop's running offers, as the storefront reads them (helpers/offer-basket). */
  live_offers?: LiveOffers | null;
}

export type Tenant = SectionTenant;

/** Product as sections see it. Storefront-only fields are optional and
 * additive (slug, category_id, display_order, images, etc.) — the storefront
 * Product extends BaseProduct with the same fields. */
export interface Product extends BaseProduct {
  slug?: string | null;
  is_visible?: boolean;
  category_id?: string | null;
  /** Build-your-own box: the number of pieces (products.box_slots). Null =
   *  not a box. The pieces are the products of `box_category_id`. */
  box_slots?: number | null;
  box_category_id?: string | null;
  /** The piece's outer size seen from the front (products.dimensions_json,
   *  read by `pieceSizeFromDimensions`). Null/absent = not given. */
  dimensions?: PieceSize | null;
  /** Made after the order, in the merchant's own days (`leadTimeLine`). */
  made_to_order?: boolean | null;
  lead_days_min?: number | null;
  lead_days_max?: number | null;
  /** Gift occasions this product fits (occasion_picker ids). */
  occasions?: GiftOccasionId[];
  /** Kids: the ages it suits, whole years (read by `ageRangeOf`). */
  age_min_years?: number | null;
  age_max_years?: number | null;
  /** Booking (T10): a service is booked for a time, not shipped. Bookable
   *  when product_type is "service", booking is on and it has minutes. */
  product_type?: string | null;
  duration_minutes?: number | null;
  booking_enabled?: boolean | null;
  /** Offered as an extra in the gift flow. */
  gift_addon?: boolean;
  display_order?: number;
  images?: string[];
  /** Short marketing line (per-product promo notice on the funnel PDP). */
  short_description?: string | null;
  /** `description` as the merchant shaped it: headings, lists, bold words
   *  (helpers/rich-text). PDP only; absent = plain words. */
  description_rich?: RichBlock[];
  /** Merchant-entered public identity (products.brand / display_name /
   *  size_ml). Null = not shown; never derived from the marketing name. */
  brand?: string | null;
  display_name?: string | null;
  size_ml?: number | null;
  /** Who the scent is marketed to; null = no tag. */
  gender?: "men" | "women" | "unisex" | null;
  /** Ordered gallery photo URLs (products.gallery_urls jsonb, coerced to a
   *  clean string[] by the consuming app before it reaches sections). */
  gallery_urls?: string[];
  /** A few seconds of video that play inside the product's photo
   *  (helpers/clip-mark). Absent = none. */
  clip?: ShownClip;
  /** Per-product feature cards (note highlights) — hidden when absent. */
  feature_cards?: { image_url?: string; title: string; body: string }[];
  /** The shop's own names for the description, note cards and specs (its
   *  page parts list); absent = the design's. */
  description_title?: string;
  feature_cards_title?: string;
  specs_title?: string;
  /** The shop's own page parts this product shows (text, list, table, fixed
   *  text), in the shop's order, each with its place. PDP only; absent = none. */
  page_parts?: PlacedPart[];
  /** Optional ISO date — used for "newest" sort fallbacks + the "New" card badge. */
  created_at?: string;
  /** Optional merchandising flag — drives the "Bestseller" card badge when set. */
  is_bestseller?: boolean;
  /** 1 = the tenant's best seller over the trailing 180 days of fulfilled
   *  orders, NULL/absent = outside the top 20. Computed in the database
   *  (`refresh_bestseller_ranks()`), never edited by hand — the storefront
   *  only reads the ordinal, never the underlying unit volumes. */
  bestseller_rank?: number | null;
  /** Quantity price breaks, when the merchant set any. Populated on the PDP.
   *  The SERVER re-derives the same price from these at checkout, so the
   *  ladder shown here and the price charged cannot drift. */
  price_tiers?: PriceTier[];
  /** True when the product has enabled variants: it must be bought as one of
   *  them, so a surface without a variant picker (grid quick-add, bundles)
   *  sends the shopper to the product page instead of adding it. The
   *  checkout refuses a variant-less line for such a product regardless. */
  sold_by_variant?: boolean;
  /** Add-on offers this product carries. Populated on the PDP; the checkout
   *  server re-derives the discount and only honours it when this product is
   *  in the same order. */
  order_bumps?: OrderBumpOffer[];
  /** The products those offers point at, resolved alongside them so a
   *  section never has to hope they appear in a capped page-level list. */
  order_bump_products?: Product[];
  /** Merchant-defined attributes, already paired with their definitions and
   *  ordered by the merchant's `display_order`. Populated where a section
   *  needs them (the PDP today); absent elsewhere, and sections must render
   *  nothing rather than a placeholder when the list is empty. */
  attributes?: ResolvedProductAttribute[];
  /** Optional variant list — populated on the PDP. */
  variants?: ProductVariant[];
  /** The options the product is sold in (colour, size…). Populated on the
   *  PDP and on listings, with the variants or `variant_summary`. */
  options?: ProductOptionSummary[];
  /** Listing-only variant rows (see `VariantSummary`). */
  variant_summary?: VariantSummary[];
  /** Approved-review aggregates (real data, storefront-populated). Sections
   *  must hide rating UI entirely when these are absent or zero — never
   *  fabricate a rating. */
  review_count?: number;
  avg_rating?: number;
  /** APPROVED reviews resolved server-side by the product page (newest
   *  first, capped) so the reviews section paints its list in the SSR HTML.
   *  Absent on pages that don't preload them — sections fall back to a
   *  client fetch. */
  reviews?: ReviewSummaryItem[];
}

/** One approved review as the storefront preloads it into `Product.reviews`:
 *  exactly the columns `/api/reviews` GET returns (no moderation status —
 *  only approved rows ever reach this list). */
export type ReviewSummaryItem = Pick<
  ProductReview,
  | "id"
  | "product_id"
  | "rating"
  | "title"
  | "body"
  | "author_name"
  | "photo_urls"
  | "created_at"
>;

export interface ProductVariant extends BaseProductVariant {
  /** Variants always carry a concrete price when rendered (the product's when the row has none). */
  price: number;
  reserved_quantity?: number | null;
  compare_at_price?: number | null;
  image_url?: string | null;
  /** The variant's value per option, by option name ({ "اللون": "بيج", "المقاس": "M" }). */
  option_values?: Record<string, string> | null;
}

/** One option a product is sold in (colour, size…), as the merchant set it up. */
export interface ProductOptionSummary {
  name: string;
  /** "color", "size" or "custom". */
  option_type: string;
  /** The merchant's values, in the merchant's order. */
  values: string[];
  /** Per value extras; a colour carries its swatch `hex`, a size its own
   *  outer `size` when the merchant gave one. */
  values_metadata?: Array<{ label: string; hex?: string; size?: PieceSize }> | null;
}

/** A variant as a listing needs it: which options it is, whether it can be
 *  bought, and its own photo. Listings only; the PDP carries full variants. */
export interface VariantSummary {
  /** The variant row, so a listing that has a picker (the Kids sheet) can
   *  add it to the cart. The checkout re-reads it tenant-scoped. */
  id?: string;
  name?: string | null;
  /** Its own price. Absent when it sells at the product's, so whatever moves
   *  the product's price for this shopper (a price test) moves it too. */
  price?: number;
  option_values: Record<string, string> | null;
  /** Units the storefront sells against (real stock, or the keep-selling
   *  allowance); 0 only when the merchant closed it. */
  available: number;
  image_url: string | null;
}
