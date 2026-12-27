import type { CSSProperties } from "react";
import { readsRtl } from "../helpers/reading";
import { ARRANGEMENTS, pictureRows, priceDigits, shopName, type StyledLook } from "./arrangement";
import { entryDetail, EntryPrice, PictureImage, PicturePhoto } from "./parts";
import type { PriceListPictureProps } from "./price-list-picture";
import { shopColourVars } from "./shop-colours";
import { priceListString } from "./strings";

/** The picture of a look that is a style alone: the same parts in every one, arranged and dressed by its CSS. */
export function ListPicture({ look, kind, locale, shop, day, entries, fontClass, qr }: PriceListPictureProps & { look: StyledLook }) {
  const { shop: name, letter, tones } = ARRANGEMENTS[look];
  const rows = pictureRows(entries, look);
  const { style, ...lettering } = shopName(shop, name.picture, letter);
  let place = 0;
  return (
    <div
      className={`pl pl-pic pl-${look} ${fontClass}`}
      data-reading={readsRtl(locale) ? "rtl" : "ltr"}
      data-locale={locale}
      data-count={entries.length}
      {...lettering}
      style={{ ...style, ...shopColourVars(shop.colour), "--pl-rows": rows.length } as CSSProperties}
    >
      <div className="pl-top">
        {shop.logo && <PictureImage className="pl-logo" src={shop.logo} />}
        <h1 className="pl-shop">{shop.name}</h1>
        <p className="pl-sub">
          <span>{priceListString(kind === "wholesale" ? "wholesale" : "title", locale)}</span>
          <span className="pl-day">{day}</span>
        </p>
      </div>
      <div className="pl-list">
        {rows.map((row) => (
          <div key={row[0].id} className="pl-line" data-of={row.length} style={{ "--of": row.length } as CSSProperties}>
            {row.map((entry) => {
              const detail = entryDetail(entry, locale);
              return (
                <div key={entry.id} className="pl-item" data-tone={place++ % tones} style={{ "--n": priceDigits(entry) } as CSSProperties}>
                  <span className="pl-photo"><PicturePhoto entry={entry} /></span>
                  <span className="pl-who">
                    <span className="pl-name">{entry.name}</span>
                    {detail && <span className="pl-detail">{detail}</span>}
                  </span>
                  <EntryPrice entry={entry} locale={locale} />
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="pl-foot">
        <div className="pl-qr" dangerouslySetInnerHTML={{ __html: qr }} />
        <p>{priceListString("scan", locale)}</p>
      </div>
    </div>
  );
}
