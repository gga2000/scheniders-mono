// =====================================================================
// What a chat shows under the link of a shop's price list
// =====================================================================
// The list's own picture, in the look the shop picked: its name and its
// first products. No prices: a chat keeps the picture it was sent with, and
// prices change.
//
// The address holds a hash of everything on the picture, so a new look, name
// or photo is a new address and the old copy can be cached for good.
// =====================================================================

import type { PriceListLook } from "@scheniders/shared";
import { priceListString } from "@scheniders/sections/price-list";
import { coverPhotos } from "@scheniders/sections/price-list/cover";
import { drawableName } from "./made-share-picture";
import { storeColour, type PriceListPageData } from "./price-list";
import { storeDisplayName } from "./seo";
import { sharePictureVersion, storagePictureUrl, type SharePicture } from "./share-picture";
import type { Tenant } from "./types";

/** What the picture shows. */
export interface PriceListCover {
  look: PriceListLook;
  name: string;
  /** «قائمة الأسعار», in the store's own language. */
  line: string;
  /** Product photos in our storage, as many as the look's cover shows. */
  photos: string[];
  /** The store's main colour, which one look is painted with. */
  colour: string | null;
}

/** Raise when the drawing changes, so every list's picture gets a new address. */
const DRAWING = "1";

export function priceListCover(tenant: Tenant, { look, kind, entries }: Pick<PriceListPageData, "look" | "kind" | "entries">): PriceListCover {
  const photos = entries.flatMap((entry) => (entry.soldOut ? [] : (storagePictureUrl(entry.image) ?? [])));
  return {
    look,
    name: drawableName(storeDisplayName(tenant)),
    line: priceListString(kind === "wholesale" ? "wholesale" : "title", tenant.store_config_v2?.default_locale ?? "ar"),
    photos: photos.slice(0, coverPhotos(look)),
    colour: storeColour(tenant),
  };
}

export const priceListCoverVersion = ({ look, name, line, photos, colour }: PriceListCover): string =>
  sharePictureVersion(JSON.stringify([DRAWING, look, name, line, photos, colour]));

/** The picture's address, or none on a request without a host. */
export function priceListSharePicture(baseUrl: string, code: string, cover: PriceListCover): SharePicture | undefined {
  if (!baseUrl) return undefined;
  return { url: `${baseUrl}/share-picture/list/${code}/${priceListCoverVersion(cover)}`, type: "image/jpeg" };
}
