import type { CSSProperties } from "react";
import Image from "next/image";
import { groupPriceList, type PriceListEntry } from "@scheniders/shared";
import { readsRtl } from "../helpers/reading";
import { ARRANGEMENTS, phoneRows, priceDigits, shopName, type StyledLook } from "./arrangement";
import { entryDetail, EntryLetter, EntryPrice, OnlyHolders } from "./parts";
import type { PriceListPhoneProps } from "./price-list-phone";
import { shopColourVars } from "./shop-colours";
import { priceListString } from "./strings";

/** From this many products under each category on, its name says where to look. */
const NAMED_FROM = 3;

/** The categories when their names help, else one run in the shop's own order. */
function partsOf(entries: readonly PriceListEntry[]): Array<{ category: string | null; entries: readonly PriceListEntry[] }> {
  const groups = groupPriceList(entries);
  return groups.length > 1 && entries.length >= groups.length * NAMED_FROM ? groups : [{ category: null, entries }];
}

/** The phone page of a look that is a style alone: the same parts in every one, arranged and dressed by its CSS. */
export function ListPage({ look, kind, locale, shop, day, entries, fontClass, link, add, bar, unoptimized }: PriceListPhoneProps & { look: StyledLook }) {
  const { shop: name, letter, tones, across } = ARRANGEMENTS[look];
  const wholesale = kind === "wholesale";
  const { style, ...lettering } = shopName(shop, name.phone, letter);
  let place = 0;
  return (
    <div
      className={`pl pl-phone pl-${look} ${fontClass}`}
      data-price-list={look}
      data-reading={readsRtl(locale) ? "rtl" : "ltr"}
      data-locale={locale}
      {...lettering}
      style={{ ...style, ...shopColourVars(shop.colour) }}
    >
      <header className="pl-top">
        {/* Merchants upload logos of any shape and host: shown as they are. */}
        {shop.logo && <Image className="pl-logo" src={shop.logo} alt="" width={64} height={64} unoptimized />}
        <h1 className="pl-shop">{shop.name}</h1>
        <p className="pl-sub">
          <span>{priceListString(wholesale ? "wholesale" : "todayPlain", locale)}</span>
          <span className="pl-day">{day}</span>
        </p>
        {wholesale && <OnlyHolders locale={locale} />}
      </header>
      {entries.length === 0 && <p className="pl-none">{priceListString("empty", locale)}</p>}
      {partsOf(entries).map((part) => (
        <section key={part.category ?? ""} className="pl-part">
          {part.category && <h2 className="pl-group">{part.category}</h2>}
          <div className="pl-list">
            {phoneRows(part.entries, across).map((row) => (
              <div key={row[0].id} className="pl-line" data-of={row.length}>
                {row.map((entry) => {
                  const at = place++;
                  const detail = entryDetail(entry, locale);
                  return (
                    <div key={entry.id} className={entry.soldOut ? "pl-item pl-out" : "pl-item"} data-tone={at % tones} style={{ "--n": priceDigits(entry) } as CSSProperties}>
                      {link(
                        entry,
                        "pl-link",
                        <>
                          <span className="pl-photo">
                            {entry.image ? (
                              <Image src={entry.image} alt="" width={200} height={200} loading={at < 4 ? "eager" : "lazy"} unoptimized={unoptimized(entry.image)} />
                            ) : (
                              <EntryLetter name={entry.name} />
                            )}
                          </span>
                          <span className="pl-who">
                            <span className="pl-name">{entry.name}</span>
                            {detail && <span className="pl-detail">{detail}</span>}
                          </span>
                          <EntryPrice entry={entry} locale={locale} />
                        </>,
                      )}
                      <div className="pl-add">{add(entry)}</div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </section>
      ))}
      {bar && <div className="pl-bar">{bar}</div>}
    </div>
  );
}
