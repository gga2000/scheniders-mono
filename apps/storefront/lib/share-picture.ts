// =====================================================================
// Share pictures: the picture a link preview shows (og:image)
// =====================================================================
// A link preview is fetched by WhatsApp, Facebook, TikTok and the rest, and
// each has limits on the picture: WhatsApp shows none over 600 KB (see
// https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews/).
// Merchants upload what their phone or designer gave them, so a product's
// main picture can be a 2.4 MB PNG: fine on the page, where the image
// optimiser resizes it, and no picture at all in a WhatsApp chat.
//
// So a share card never points at the upload itself. It points at the
// store's own `/share-picture/...` address, which answers with the same
// picture as a light JPEG (lib/share-picture-render.ts).
//
// The address carries a short hash of the upload's URL. A replaced picture
// has a new URL, so a new address, and the old one can be cached for good.
// Only an address whose hash matches a picture the store shows today is
// answered: the route resizes nothing a caller makes up.
// =====================================================================

import { createHash } from "node:crypto";
import { isBuilderConfig, type StoreConfigV2 } from "@scheniders/shared";

/** Where every store keeps its uploads: this project's public storage. */
const STORAGE_PUBLIC_PATH = "/storage/v1/object/public/";

/** The origin of this project's storage, or null when it is not configured. */
function storageOrigin(): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!base || !URL.canParse(base)) return null;
  return new URL(base).origin;
}

/**
 * The upload as an address safe to fetch: a public object of this project's
 * own storage, with its path normalised (the URL parser resolves `..` and
 * `%2e%2e`, so a stored value cannot climb out of the public folder to
 * another API on the same origin). Null for anything else: a picture kept on
 * another site, a path into the storefront's own public folder, or text that
 * is not an address at all.
 */
export function storagePictureUrl(source: string | null | undefined): string | null {
  const origin = storageOrigin();
  const raw = source?.trim();
  if (!origin || !raw || !URL.canParse(raw)) return null;
  const url = new URL(raw);
  if (url.origin !== origin || url.username || url.password) return null;
  if (!url.pathname.startsWith(STORAGE_PUBLIC_PATH)) return null;
  return url.href;
}

/** The part of a share picture's address that names the upload it was made from. */
export function sharePictureVersion(source: string): string {
  return createHash("sha256").update(source.trim()).digest("hex").slice(0, 12);
}

/** What a link preview is given for a picture. */
export interface SharePicture {
  url: string;
  /** Set only when the address answers with a known type. */
  type?: "image/jpeg";
}

/**
 * The link-preview picture for a store-wide or page-wide upload (the store's
 * share picture, a page's own). `baseUrl` is the store's public base, as
 * `getStorefrontBase` gives it. An upload outside our storage is passed on
 * as it is: there is nothing of ours to resize.
 */
export function storeSharePicture(
  baseUrl: string,
  source: string | null | undefined,
): SharePicture | undefined {
  const raw = source?.trim();
  if (!raw) return undefined;
  if (!baseUrl || !storagePictureUrl(raw)) return { url: raw };
  return { url: `${baseUrl}/share-picture/${sharePictureVersion(raw)}`, type: "image/jpeg" };
}

/**
 * The link-preview picture for a product's main picture. Addressed by the
 * product's id: a slug can hold a dot, which the proxy reads as a static file.
 */
export function productSharePicture(
  baseUrl: string,
  product: { id: string; image_url?: string | null },
): SharePicture | undefined {
  const raw = product.image_url?.trim();
  if (!raw) return undefined;
  if (!baseUrl || !storagePictureUrl(raw)) return { url: raw };
  return {
    url: `${baseUrl}/share-picture/product/${product.id}/${sharePictureVersion(raw)}`,
    type: "image/jpeg",
  };
}

/**
 * Every upload a store's config can put on a share card: the brand kit's
 * share picture, the legacy SEO one, and each page's own (built-in and
 * custom pages). The `/share-picture/<version>` route answers only for
 * these, so it has to list exactly what the pages can point at.
 */
export function storeConfigPictures(tenant: {
  store_config?: { seo?: { og_image_url?: string | null } | null } | null;
  /** Untyped: stores hold configs older than today's shape. */
  store_config_v2?: unknown;
}): string[] {
  const v2 = tenant.store_config_v2 as StoreConfigV2 | null | undefined;
  const found: (string | null | undefined)[] = [tenant.store_config?.seo?.og_image_url];
  if (isBuilderConfig(v2)) {
    found.push(v2.brand_kit?.identity?.og_image_url);
    for (const page of v2.pages) found.push(page.meta?.og_image_url);
    for (const page of Array.isArray(v2.custom_pages) ? v2.custom_pages : []) {
      found.push(page.meta?.og_image_url);
    }
  }
  const urls = found.map((u) => u?.trim()).filter((u): u is string => Boolean(u));
  return [...new Set(urls)];
}
