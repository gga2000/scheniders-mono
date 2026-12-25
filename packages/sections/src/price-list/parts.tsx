import type { CSSProperties, ReactNode } from "react";
import { productSoldBy, qtyLabel, type LocaleCode, type PriceListEntry, type PriceListKind, type PriceListLook } from "@scheniders/shared";
import { piecesText, priceListString } from "./strings";

export interface PriceListShop {
  name: string;
  logo: string | null;
}

/** What the phone page and the picture both need to draw a list. */
export interface PriceListSheet {
  look: PriceListLook;
  kind: PriceListKind;
  locale: LocaleCode;
  shop: PriceListShop;
  /** «24 كانون الأول» */
  day: string;
  entries: readonly PriceListEntry[];
  /** PRICE_LIST_FONTS[look], which only a Next app can load. */
  fontClass: string;
}

/** The shop's name as large as its length lets it stay on two lines at most. */
export function shopNameSize(name: string, largest: number, width: number): CSSProperties {
  const size = Math.max(largest * 0.42, Math.min(largest, (width * 2.1) / Math.max(1, name.length)));
  return { "--pl-shop": `${Math.round(size)}px` } as CSSProperties;
}

/** A price as the list shows it: «من 25,000», and what it was crossed out. */
export function EntryPrice({ entry, locale }: { entry: PriceListEntry; locale: LocaleCode }) {
  return (
    <span className="pl-price">
      <span>
        {entry.from && <span className="pl-from">{priceListString("from", locale)}</span>}
        <span className="pl-num">{entry.price.toLocaleString("en-US")}</span>
      </span>
      {entry.was !== null && <s className="pl-num pl-was">{entry.was.toLocaleString("en-US")}</s>}
    </span>
  );
}

/** The line under a name: its size, and in a wholesale list the least pieces or weight. */
export function entryDetail(entry: PriceListEntry, locale: LocaleCode): string {
  const { minPieces: least } = entry;
  if (least === null || least <= 1) return entry.detail;
  const count = productSoldBy(entry) ? qtyLabel(entry, least, locale) : piecesText(least, locale);
  return [priceListString("atLeast", locale, { count }), entry.detail].filter(Boolean).join(" · ");
}

/** In place of a photo the product does not have. */
export function EntryLetter({ name }: { name: string }) {
  return <span className="pl-letter">{[...name.trim()][0] ?? ""}</span>;
}

export function Glyph({ size, width = 2, children }: { size: number; width?: number; children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}
