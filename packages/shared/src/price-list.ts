import { z } from "zod";
import { perStepLabel } from "./sell-unit";
import { codeFromTenantCookie, tenantCodeCookieValue } from "./tenant-code-cookie";

// =====================================================================
// The shop's price list («قائمة الأسعار»)
// =====================================================================
// Ticked products in the shop's own order, as one link and one picture
// (public.price_lists). The store's page and the merchant app's preview are
// drawn from the same entries, made here, so what the shop sees is what the
// customer opens. Retail prices are the store's own, read when the page is
// opened; wholesale ones belong to the list and show only behind its link.
// =====================================================================

export const PRICE_LIST_KINDS = ["retail", "wholesale"] as const;
export type PriceListKind = (typeof PRICE_LIST_KINDS)[number];

/** The looks a shop picks from; the first is what a new list opens in. */
export const PRICE_LIST_LOOKS = ["shanasheel", "menu", "poster", "hills", "kashi", "stamps", "magazine", "bow", "led", "sadu", "daftar", "velvet", "sufra", "nights", "brand", "gallery"] as const;
export type PriceListLook = (typeof PRICE_LIST_LOOKS)[number];

/** The most products one list holds (save_price_list). */
export const PRICE_LIST_MAX = 200;
/** How many fit in one picture; a longer list makes more pictures. */
export const PRICE_LIST_PER_PICTURE = 8;

const CODE = /^[0-9a-f]{12}$/;
const PATH = /^(\/s\/[^/]+)?\/l\/[^/]+\/?$/;

export const isPriceListCode = (code: string): boolean => CODE.test(code);
export const priceListPath = (code: string): string => `/l/${code}`;
/** Whether a store path is a price list's link. */
export const isPriceListPath = (pathname: string): boolean => PATH.test(pathname);

/** Remembers the list a shopper came through, so their order counts for it. */
export const PRICE_LIST_COOKIE = "sb_list";
export const PRICE_LIST_COOKIE_MAX_AGE = 7 * 24 * 60 * 60;
export const priceListCookieValue = tenantCodeCookieValue;
export const priceListCodeFromCookie = (tenantId: string, value: string | null | undefined): string | null =>
  codeFromTenantCookie(tenantId, value, isPriceListCode);

/** One product of a list as the database keeps it; the prices are the wholesale list's. */
export const priceListItemSchema = z.object({
  product_id: z.string(),
  price_iqd: z.number().nullable(),
  min_pieces: z.number().nullable(),
});
export type PriceListItem = z.infer<typeof priceListItemSchema>;

/** public.price_list_by_link */
export const priceListSchema = z.object({
  kind: z.enum(PRICE_LIST_KINDS),
  look: z.enum(PRICE_LIST_LOOKS),
  items: z.array(priceListItemSchema),
});

/** What an entry is made from: the store's product, or the merchant app's. */
export interface PriceListProduct {
  id: string;
  name: string;
  /** What the store charges for one, its plain offers taken off. */
  price: number;
  compare_at_price?: number | null;
  image_url?: string | null;
  size_ml?: number | null;
  brand?: string | null;
  sell_unit?: string | null;
  unit_step?: number | null;
  category?: string | null;
  soldOut: boolean;
  /** The sizes or colours it is sold in; empty when it is one thing. */
  variants: ReadonlyArray<{ name: string | null; price: number }>;
}

export interface PriceListEntry {
  id: string;
  name: string;
  /** The small line under the name: its size, its sizes, or its brand. */
  detail: string;
  price: number;
  /** Some of its sizes cost more. */
  from: boolean;
  /** The price crossed out beside it: before the offer, or the store's own price in a wholesale list. */
  was: number | null;
  image: string | null;
  category: string | null;
  soldOut: boolean;
  /** Wholesale: the least pieces at this price. */
  minPieces: number | null;
  /** What one of it is, as on the product: a piece, or its smallest amount by weight (qtyLabel). */
  sell_unit: string | null;
  unit_step: number | null;
}

/** «S، M، L» while it stays short; more sizes than that are for the product's page. */
const DETAIL_VARIANTS = 4;

function detailOf(product: PriceListProduct, locale: string): string {
  const step = perStepLabel(product, locale);
  if (step) return step;
  if (product.size_ml) return locale === "en" ? `${product.size_ml} ml` : `${product.size_ml} مل`;
  const names = product.variants.flatMap((v) => v.name ?? []);
  if (names.length > 0 && names.length <= DETAIL_VARIANTS) {
    if (locale === "en") return names.join(", ");
    // Each size stands alone (U+2068 to U+2069), so Latin ones run the reading way too and a cut line loses the last.
    return names.map((name) => `\u2068${name}\u2069`).join("، ");
  }
  return product.brand ?? "";
}

export function priceListEntry(product: PriceListProduct, item: PriceListItem, locale: string): PriceListEntry {
  const prices = product.variants.length > 0 ? product.variants.map((v) => v.price) : [product.price];
  const lowest = Math.min(...prices);
  const wholesale = item.price_iqd !== null;
  const price = item.price_iqd ?? lowest;
  const before = wholesale ? lowest : (product.compare_at_price ?? 0);
  return {
    id: product.id,
    name: product.name,
    detail: detailOf(product, locale),
    price,
    from: !wholesale && Math.max(...prices) > lowest,
    was: before > price ? before : null,
    image: product.image_url ?? null,
    category: product.category ?? null,
    soldOut: product.soldOut,
    minPieces: item.min_pieces,
    sell_unit: product.sell_unit ?? null,
    unit_step: product.unit_step ?? null,
  };
}

/** The entries under their category names, in the order the shop put them. */
export function groupPriceList(entries: readonly PriceListEntry[]): Array<{ category: string | null; entries: PriceListEntry[] }> {
  const groups = new Map<string | null, PriceListEntry[]>();
  for (const entry of entries) {
    const list = groups.get(entry.category);
    if (list) list.push(entry);
    else groups.set(entry.category, [entry]);
  }
  return [...groups].map(([category, list]) => ({ category, entries: list }));
}

/** The pictures of a list: what is in stock, eight to a picture. */
export function priceListPictures(entries: readonly PriceListEntry[]): PriceListEntry[][] {
  const shown = entries.filter((entry) => !entry.soldOut);
  const pictures: PriceListEntry[][] = [];
  for (let i = 0; i < shown.length; i += PRICE_LIST_PER_PICTURE) pictures.push(shown.slice(i, i + PRICE_LIST_PER_PICTURE));
  return pictures;
}
