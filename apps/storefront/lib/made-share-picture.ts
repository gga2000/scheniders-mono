// =====================================================================
// The share picture of a store that uploaded none
// =====================================================================
// A link without a picture is a thin grey line in a chat. So a store with no
// share picture of its own gets one made from what it already has: its name
// on its colour, beside the photo of its first product with a photo. The
// moment the merchant uploads a share picture, theirs is used instead.
//
// The address holds a hash of everything on the picture, so a new name,
// colour or photo is a new address and the old copy can be cached for good.
// =====================================================================

import { buildBrandKitVars, isBuilderConfig } from "@scheniders/shared";
import { optionalPart } from "./catalog-lookup";
import { listProducts } from "./queries";
import { storeDisplayName, storeOgImage } from "./seo";
import { sharePictureVersion, storagePictureUrl, storeSharePicture, type SharePicture } from "./share-picture";
import type { Tenant } from "./types";

/** What a made picture shows. */
export interface MadePicture {
  name: string;
  /** The store's colour, and the colour that reads on it (`#rrggbb`). */
  ground: string;
  ink: string;
  /** A product photo in our storage; null draws the name alone. */
  photo: string | null;
}

/** Fermi's own near-black, for a store that never picked a colour. */
const PLAIN = { ground: "#1a1a1a", ink: "#ffffff" } as const;
const LONGEST_NAME = 60;
/** Raise when the drawing changes, so every store's picture gets a new address. */
const DRAWING = "1";

/** The name without what the picture's font cannot draw (emoji). */
export function drawableName(name: string): string {
  const plain = name.replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, "").replace(/\s+/g, " ").trim();
  return plain.length <= LONGEST_NAME ? plain : `${plain.slice(0, LONGEST_NAME).trim()}…`;
}

/** `#rrggbb` or the fallback: the value goes into the drawing's markup. */
export function pictureColour(value: unknown, fallback: string): string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

export async function madePicture(tenant: Tenant): Promise<MadePicture> {
  const v2 = tenant.store_config_v2;
  // CSS custom properties, which React's own style type does not name.
  const vars: Record<string, unknown> = isBuilderConfig(v2) ? { ...buildBrandKitVars(v2.brand_kit) } : {};
  // The picture is a nicety: when the products cannot be read it shows the name alone.
  const products = await optionalPart(listProducts(tenant.id, { limit: 24, withAttributes: true }), []);
  return {
    name: drawableName(storeDisplayName(tenant)),
    ground: pictureColour(vars["--bk-primary"], PLAIN.ground),
    ink: pictureColour(vars["--bk-on-primary"], PLAIN.ink),
    photo: products.map((p) => storagePictureUrl(p.image_url)).find((url) => url !== null) ?? null,
  };
}

export function madePictureVersion(made: MadePicture): string {
  return sharePictureVersion(JSON.stringify([DRAWING, made.name, made.ground, made.ink, made.photo]));
}

/**
 * The picture on a store page's share card: the page's own, else the store's,
 * else the made one. The products are read only for a store that needs it.
 */
export async function storeCardPicture(
  tenant: Tenant,
  baseUrl: string,
  own?: string | null,
): Promise<SharePicture | undefined> {
  const uploaded = storeSharePicture(baseUrl, own?.trim() || storeOgImage(tenant));
  if (uploaded || !baseUrl) return uploaded;
  return {
    url: `${baseUrl}/share-picture/made/${madePictureVersion(await madePicture(tenant))}`,
    type: "image/jpeg",
  };
}
