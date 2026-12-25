// =====================================================================
// Share cards: what a store page shows when its link is sent to someone
// =====================================================================
// Next does not merge a page's `openGraph` with the layout's: a page that
// sets a title alone loses the store's picture, name and locale, and a page
// that sets none shows the store's title instead of its own. So every page
// builds its whole card here, for Open Graph and Twitter alike.
// =====================================================================

import type { Metadata } from "next";
import type { PageId } from "@scheniders/shared";
import { getStorefrontBase, ogLocaleFor, storeDisplayName } from "./seo";
import { storeCardPicture } from "./made-share-picture";
import type { SharePicture } from "./share-picture";
import { pageSeo } from "./storefront-runtime";
import type { Tenant } from "./types";

/** The store's own title: its SEO title, else its brand name. */
export function storeTitle(tenant: Tenant): string {
  return (
    tenant.store_config?.seo?.meta_title ||
    tenant.store_config_v2?.brand_kit?.identity?.name ||
    tenant.business_name
  );
}

/**
 * What the store says about itself, for every page without a description of
 * its own: the merchant's SEO text, else the home page's description from the
 * builder, and only then a generic line.
 */
export function storeDescription(tenant: Tenant): string {
  const v2 = tenant.store_config_v2;
  const home = pageSeo(v2, "home", v2?.default_locale ?? "ar").description;
  return (
    tenant.store_config?.seo?.meta_description ||
    home?.trim() ||
    `${storeDisplayName(tenant)} — شوف أفضل المنتجات واطلب الآن`
  );
}

/** One page's whole share card. */
export function shareCard(opts: {
  tenant: Tenant;
  title: string;
  description?: string;
  /** The page's own address; left out when the request has no host. */
  url?: string;
  picture?: SharePicture;
}): Pick<Metadata, "openGraph" | "twitter"> {
  const { tenant, title, description, url, picture } = opts;
  return {
    openGraph: {
      type: "website",
      locale: ogLocaleFor(tenant.store_config_v2?.default_locale),
      siteName: storeDisplayName(tenant),
      title,
      ...(description ? { description } : {}),
      ...(url ? { url } : {}),
      ...(picture ? { images: [{ ...picture, alt: title }] } : {}),
    },
    twitter: {
      card: picture ? "summary_large_image" : "summary",
      title,
      ...(description ? { description } : {}),
      ...(picture ? { images: [{ url: picture.url, alt: title }] } : {}),
    },
  };
}

/**
 * Metadata of a store page at `path`: its canonical address (without it
 * Google may index the page under a subdomain and a custom domain at once)
 * and its whole share card, with the store's description and picture where
 * the page has none of its own.
 */
export async function storePageMetadata(opts: {
  tenant: Tenant;
  tenantParam: string;
  path: string;
  title: string;
  description?: string;
  /** The page's own picture (an upload's address). */
  picture?: string | null;
}): Promise<Metadata> {
  const { tenant, title } = opts;
  const { origin, baseUrl } = await getStorefrontBase(opts.tenantParam);
  const url = origin ? `${baseUrl}${opts.path}` : undefined;
  const description = opts.description?.trim() || undefined;
  return {
    title,
    ...(description ? { description } : {}),
    ...(url ? { alternates: { canonical: url } } : {}),
    ...shareCard({
      tenant,
      title,
      description: description ?? storeDescription(tenant),
      url,
      picture: await storeCardPicture(tenant, baseUrl, opts.picture),
    }),
  };
}

/** `storePageMetadata` for a built-in page, whose merchant-written title,
 *  description, picture and noindex (its PageMeta) win over the defaults. */
export async function builtInPageMetadata(opts: {
  tenant: Tenant | null;
  tenantParam: string;
  pageId: PageId;
  path: string;
  /** Title when the merchant wrote none: the page's name and the store's. */
  title: string;
}): Promise<Metadata> {
  const { tenant, tenantParam, pageId, path } = opts;
  if (!tenant) return { title: opts.title };
  const v2 = tenant.store_config_v2;
  const own = pageSeo(v2, pageId, v2?.default_locale ?? "ar");
  return {
    ...(await storePageMetadata({
      tenant,
      tenantParam,
      path,
      title: own.title ?? opts.title,
      description: own.description,
      picture: own.picture,
    })),
    ...(own.noindex ? { robots: { index: false, follow: false } } : {}),
  };
}
