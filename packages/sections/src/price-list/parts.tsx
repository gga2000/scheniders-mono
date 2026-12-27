import type { CSSProperties, ReactNode } from "react";
import { productSoldBy, qtyLabel, type LocaleCode, type PriceListEntry, type PriceListKind, type PriceListLook } from "@scheniders/shared";
import { piecesText, priceListString } from "./strings";

export interface PriceListShop {
  name: string;
  logo: string | null;
  /** The store's main colour (#rrggbb), which one of the looks wears. */
  colour: string | null;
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
  return [priceListString("atLeast", locale, { count }), entry.detail].filter(Boolean).join("\u00a0· ");
}

/** In place of a photo the product does not have. */
export function EntryLetter({ name }: { name: string }) {
  return <span className="pl-letter">{[...name.trim()][0] ?? ""}</span>;
}

/** A wholesale list says who sees it. */
export function OnlyHolders({ locale }: { locale: LocaleCode }) {
  return (
    <p className="pl-lock">
      <Glyph size={18}>
        <rect x="5" y="11" width="14" height="9" rx="2.5" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </Glyph>
      {priceListString("onlyHolders", locale)}
    </p>
  );
}

/** A plain image: next/image would swap its source, and the file is made from what is in the page. */
export function PictureImage({ src, className }: { src: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- it is turned into a file, not a page
  return <img src={src} alt="" className={className} />;
}

export function PicturePhoto({ entry }: { entry: PriceListEntry }) {
  return entry.image ? <PictureImage src={entry.image} /> : <EntryLetter name={entry.name} />;
}

export function Glyph({ size, width = 2, children }: { size: number; width?: number; children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}
