// =====================================================================
// The shop's name and logo — one rule for every place that shows them
// =====================================================================
// A shop's identity lives in two places:
//
//   store config   brand_kit.identity.{name, logo_url}: what the storefront
//                  renders, set from Settings, the setup guide and the store
//                  editor.
//   tenant row     tenants.business_name (from sign-up) and
//                  tenants.branding.logo_url: what older screens, invoices,
//                  WhatsApp messages and the staff console read.
//
// Saves keep the two in step (set_shop_identity and publish_store_config_v2,
// migration 20261129205244). Shops saved before that can still differ, so a
// reader never picks one source on its own: the published identity wins, the
// tenant row fills in, the same order as the storefront header and the SEO
// title (packages/sections toSectionTenant, apps/storefront/lib/seo.ts).
// =====================================================================

/**
 * The most characters a shop name may have: what sign-up accepts, and what
 * the one identity save (Settings, the setup guide) accepts, so a name a shop
 * signed up with can always be saved again. set_shop_identity checks the same
 * number (migration shop_identity_one_source).
 */
export const SHOP_NAME_MAX = 120;

/** A shop name as it is saved: trimmed, one space for any run of spaces. */
export function normalizeShopName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

/** The shop's name and logo as every screen shows them. */
export interface ShopIdentity {
  /** Empty only when neither source has a name. */
  name: string;
  logoUrl: string | null;
}

/** The four values the rule reads: the published identity and the tenant row. */
export interface ShopIdentitySources {
  /** Published `brand_kit.identity.name`. */
  identityName?: string | null;
  /** Published `brand_kit.identity.logo_url`. */
  identityLogoUrl?: string | null;
  /** `tenants.business_name`. */
  businessName?: string | null;
  /** `tenants.branding.logo_url`. */
  brandingLogoUrl?: string | null;
}

function filled(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function resolveShopIdentity(sources: ShopIdentitySources): ShopIdentity {
  return {
    name: filled(sources.identityName) ?? filled(sources.businessName) ?? "",
    logoUrl: filled(sources.identityLogoUrl) ?? filled(sources.brandingLogoUrl),
  };
}

/**
 * The four sources as one PostgREST select on `tenants`, read as JSON paths so
 * the whole store config (tens of kB on a built-out store) never crosses the
 * wire for two strings. Read the row with `shopIdentityFromRow`.
 */
export const SHOP_IDENTITY_COLUMNS =
  "business_name, branding_logo_url:branding->>logo_url, identity_name:store_config_v2->brand_kit->identity->>name, identity_logo_url:store_config_v2->brand_kit->identity->>logo_url";

/** A `tenants` row read with SHOP_IDENTITY_COLUMNS. */
export interface ShopIdentityRow {
  business_name?: string | null;
  branding_logo_url?: string | null;
  identity_name?: string | null;
  identity_logo_url?: string | null;
}

export function shopIdentityFromRow(row: ShopIdentityRow | null | undefined): ShopIdentity {
  return resolveShopIdentity({
    identityName: row?.identity_name,
    identityLogoUrl: row?.identity_logo_url,
    businessName: row?.business_name,
    brandingLogoUrl: row?.branding_logo_url,
  });
}
