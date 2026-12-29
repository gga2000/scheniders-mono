/**
 * Storefront-facing types.
 * Base types come from @scheniders/shared; storefront extends them.
 */

import type { LiveOffers, BaseTenant, BaseProduct, BaseProductVariant, PlacedPart, StoreConfig, StoreConfigV2, PriceTier, OrderBumpOffer, ResolvedProductAttribute, PieceSize, GiftOccasionId, RichBlock, ShownClip } from "@scheniders/shared";
import type { ProductOptionSummary, VariantSummary } from "@scheniders/sections";

// Re-export shared types used directly
export type { Category, CartItem, CheckoutFormData } from "@scheniders/shared";
export type { TenantBranding, TenantSettings, TenantStatus } from "@scheniders/shared";
export type { TemplateName, StoreConfig, DesignTokens, SectionConfig, SEOConfig, HeroConfig, AboutConfig, ContactConfig } from "@scheniders/shared";

/** The storefront never loads the tenant's plan or internal settings (costs,
 *  integrations): they are not public, so the row it reads omits them. */
export interface Tenant extends Omit<BaseTenant, "plan" | "settings"> {
  store_config?: StoreConfig | null;
  store_config_v2?: StoreConfigV2 | null;
  store_config_v2_draft?: StoreConfigV2 | null;
  address?: string | null;
  /** The demo store (Fermi B13): its checkout says so. */
  is_demo?: boolean;
  /** Set to true ONLY by `withDraftView` (lib/tenant.ts) when this request
   *  holds a valid draft-view preview token for the tenant. Not a DB column:
   *  public loaders never set it. The render uses it to skip the merchant's
   *  production ad pixels for their own preview traffic. */
  is_draft_view?: boolean;
  /** The look this shop's merchant is trying on, at its "try-" address
   *  (lib/tenant.ts triedShop). Not a column; no shopper's page has it. */
  tried_look?: string;
  /** The shop's live offers the store honours (lib/store-offers): set by
   *  the page loaders, never a column. Sections price delivery with them. */
  live_offers?: LiveOffers | null;
}

export interface Product extends BaseProduct {
  /** Quantity price breaks (product_tiered_pricing). Populated on the PDP. */
  price_tiers?: PriceTier[];
  /** True when the product has enabled variants, so it must be bought as one
   *  (see `withVariantFlags`). Absent means not sold by variant. */
  sold_by_variant?: boolean;
  /** Add-on offers (product_order_bumps). Populated on the PDP. */
  order_bumps?: OrderBumpOffer[];
  /** Products the offers point at, resolved with them. */
  order_bump_products?: Product[];
  /** Merchant-defined attributes, resolved against the tenant's taxonomy.
   *  Populated on the PDP; see `withAttributes` in lib/queries.ts. */
  attributes?: ResolvedProductAttribute[];
  tenant_id: string;
  /** In plain words: the editor's markup never leaves lib/queries. */
  description: string | null;
  /** The same description as the merchant shaped it (headings, lists, bold), on the product's own page. */
  description_rich?: RichBlock[];
  compare_at_price: number | null;
  image_url: string | null;
  sku: string | null;
  // Storefront-only fields
  slug?: string | null;
  is_visible?: boolean;
  category_id?: string | null;
  /** Build-your-own box (products.box_slots / box_category_id). */
  box_slots?: number | null;
  box_category_id?: string | null;
  /** products.dimensions_json read from the front (lib/queries). */
  dimensions?: PieceSize | null;
  /** Made to order, in the merchant's own days. */
  made_to_order?: boolean | null;
  lead_days_min?: number | null;
  lead_days_max?: number | null;
  /** Gift occasions (products.occasions, known ids only). */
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
  /** Ordered gallery photo URLs from products.gallery_urls (jsonb, coerced to
   *  a clean string[] by lib/queries — never trust raw jsonb shape). */
  gallery_urls?: string[];
  /** The clip that plays inside the photo (products.clip), with its public link. */
  clip?: ShownClip;
  /** Per-product feature cards (products.feature_cards jsonb, coerced to
   *  well-shaped entries). Rendered as note-highlight cards on the PDP. */
  feature_cards?: { image_url?: string; title: string; body: string }[];
  /** The description, kept for search results and link previews when the shop took it off this page. */
  meta_description?: string | null;
  /** The shop's own names for the description, note cards and specs (its page parts list); absent = the design's. */
  description_title?: string;
  feature_cards_title?: string;
  specs_title?: string;
  /** The shop's own page parts this product shows, in the shop's order, each with its place (PDP only). */
  page_parts?: PlacedPart[];
  /** Merchant-entered public identity shown on the PDP (null = hidden). */
  brand?: string | null;
  display_name?: string | null;
  size_ml?: number | null;
  gender?: "men" | "women" | "unisex" | null;
  /** Approved-review aggregates, merged in by lib/queries (real data only). */
  review_count?: number;
  avg_rating?: number;
  /** The options the product is sold in (colour, size…); see `withVariantFlags`. */
  options?: ProductOptionSummary[];
  /** Listing-only variant rows for the card's colours and sizes. */
  variant_summary?: VariantSummary[];
}

export type { ProductOptionSummary, VariantSummary };

export interface ProductVariant extends BaseProductVariant {
  tenant_id: string;
  price: number;
  sku: string | null;
  image_url?: string | null;
  /** The variant's value per option, by option name. */
  option_values?: Record<string, string> | null;
}
