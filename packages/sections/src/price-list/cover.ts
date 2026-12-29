import type { PriceListLook } from "@scheniders/shared";
import type { CoverArt } from "./cover-art";
import { BOW_COVER } from "./covers/bow";
import { brandCover } from "./covers/brand";
import { DAFTAR_COVER } from "./covers/daftar";
import { GALLERY_COVER } from "./covers/gallery";
import { HILLS_COVER } from "./covers/hills";
import { KASHI_COVER } from "./covers/kashi";
import { LED_COVER } from "./covers/led";
import { MAGAZINE_COVER } from "./covers/magazine";
import { MENU_COVER } from "./covers/menu";
import { NIGHTS_COVER } from "./covers/nights";
import { POSTER_COVER } from "./covers/poster";
import { SADU_COVER } from "./covers/sadu";
import { SHANASHEEL_COVER } from "./covers/shanasheel";
import { STAMPS_COVER } from "./covers/stamps";
import { SUFRA_COVER } from "./covers/sufra";
import { VELVET_COVER } from "./covers/velvet";
import { shopColours, type ShopColours } from "./shop-colours";

// The picture a chat shows under the list's link, in the list's own look:
// some of its products and the shop's name. The store draws it as a file
// (apps/storefront/lib/price-list-cover-render.ts), so it is an SVG without
// words; the words are lettered over it.

export { COVER, type CoverFont } from "./cover-art";

/** As many products as a cover has room for. */
const COVER_PHOTOS = 3;

const COVERS: Record<PriceListLook, CoverArt | ((colours: ShopColours) => CoverArt)> = {
  shanasheel: SHANASHEEL_COVER,
  menu: MENU_COVER,
  poster: POSTER_COVER,
  hills: HILLS_COVER,
  kashi: KASHI_COVER,
  stamps: STAMPS_COVER,
  magazine: MAGAZINE_COVER,
  bow: BOW_COVER,
  led: LED_COVER,
  sadu: SADU_COVER,
  daftar: DAFTAR_COVER,
  velvet: VELVET_COVER,
  sufra: SUFRA_COVER,
  nights: NIGHTS_COVER,
  brand: brandCover,
  gallery: GALLERY_COVER,
};

/** A look's cover for a shop, whose colour only «لون متجرك» wears. */
export const coverArt = (look: PriceListLook, colour: string | null): CoverArt => {
  const cover = COVERS[look];
  return typeof cover === "function" ? cover(shopColours(colour)) : cover;
};

/** How many photos a look's cover shows: the lit board has only words. */
export const coverPhotos = (look: PriceListLook): number => (look === "led" ? 0 : COVER_PHOTOS);
