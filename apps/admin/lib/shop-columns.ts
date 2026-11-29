import { resolveShopIdentity } from "@scheniders/shared";

/**
 * The shop columns the staff console shows, named rather than "*". A shop row
 * also carries the store builder's pages (store_config, store_config_v2 and
 * their drafts) and metadata, often 100 KB or more per shop, which no console
 * screen reads: with "*" the Merchants list sent them for every shop on the page.
 */
export const SHOP_COLUMNS =
  "id, display_id, business_name, slug, plan, status, trial_ends_at, branding, settings, " +
  "contact_email, contact_phone, address, city, created_at, is_prospect, prospect_lead_id, restrictions";

/**
 * The live store's name and logo (store_config_v2.brand_kit.identity), read
 * as JSON paths next to SHOP_COLUMNS so the page never loads the store
 * config. Fold them in with withShopIdentity.
 */
export const SHOP_IDENTITY_PATHS =
  "identity_name:store_config_v2->brand_kit->identity->>name, identity_logo_url:store_config_v2->brand_kit->identity->>logo_url";

/**
 * A shop row with the name and logo its storefront shows: the live store's
 * identity first, the sign-up name and the account logo after (the platform's
 * one rule, packages/shared shop-identity). Shops saved before the platform
 * kept the two in step can still differ, and the console showed the sign-up
 * name and "No logo yet" for a shop whose storefront had both.
 */
export function withShopIdentity<
  T extends {
    business_name: string;
    branding: { logo_url?: string | null } | null;
    identity_name?: string | null;
    identity_logo_url?: string | null;
  },
>(row: T): Omit<T, "identity_name" | "identity_logo_url"> {
  const { identity_name: identityName, identity_logo_url: identityLogoUrl, ...shop } = row;
  const identity = resolveShopIdentity({
    identityName,
    identityLogoUrl,
    businessName: shop.business_name,
    brandingLogoUrl: shop.branding?.logo_url,
  });
  return {
    ...shop,
    business_name: identity.name || shop.business_name,
    branding: shop.branding || identity.logoUrl ? { ...shop.branding, logo_url: identity.logoUrl } : null,
  };
}

/** The wallet numbers the list, its cards and the compare view show. */
export const SHOP_WALLET_COLUMNS = "balance_iqd, threshold_iqd, total_charged_iqd, total_topped_up_iqd";
