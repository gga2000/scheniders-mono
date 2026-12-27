import Image from "next/image";
import type { ReactNode } from "react";
import { groupPriceList, type PriceListEntry } from "@scheniders/shared";
import { readsRtl } from "../helpers/reading";
import { ListPage } from "./list-page";
import { entryDetail, EntryLetter, EntryPrice, OnlyHolders, shopNameSize, type PriceListSheet } from "./parts";
import { priceListString } from "./strings";

export interface PriceListPhoneProps extends PriceListSheet {
  /** Wraps a product's photo and name in its link; the app's preview has none. */
  link: (entry: PriceListEntry, className: string, children: ReactNode) => ReactNode;
  /** The add button of one product. */
  add: (entry: PriceListEntry) => ReactNode;
  /** The order bar at the foot of the screen. */
  bar: ReactNode;
  /** Whether next/image may not optimise a photo (its host is not on the list). */
  unoptimized: (src: string) => boolean;
}

/** The price list as a phone shows it, in the look the shop picked. */
export function PriceListPhone(props: PriceListPhoneProps) {
  const { look } = props;
  return look === "menu" || look === "shanasheel" || look === "poster" ? <FirstLooks {...props} look={look} /> : <ListPage {...props} look={look} />;
}

function FirstLooks(props: PriceListPhoneProps & { look: "menu" | "shanasheel" | "poster" }) {
  const { look, kind, locale, shop, day, entries, fontClass, bar } = props;
  const wholesale = kind === "wholesale";
  const name = <h1 className="pl-shop">{shop.name}</h1>;
  // Merchants upload logos of any shape and host: shown as they are.
  const logo = shop.logo && <Image className="pl-logo" src={shop.logo} alt="" width={64} height={64} unoptimized />;
  const lock = wholesale && <OnlyHolders locale={locale} />;
  const heading = wholesale ? `${priceListString("wholesale", locale)}، ${day}` : priceListString("today", locale, { day });
  const empty = entries.length === 0 && <p style={{ padding: "32px 22px", textAlign: "center" }}>{priceListString("empty", locale)}</p>;
  const hero = look === "menu" ? entries.find((entry) => entry.image) : undefined;

  return (
    <div
      className={`pl pl-phone pl-${look} ${fontClass}`}
      data-price-list={look}
      data-reading={readsRtl(locale) ? "rtl" : "ltr"}
      style={shopNameSize(shop.name, { menu: 50, shanasheel: 64, poster: 38 }[look], { menu: 340, shanasheel: 340, poster: 230 }[look])}
    >
      {look === "menu" ? (
        <>
          {hero?.image && (
            <div className="pl-hero">
              <Image src={hero.image} alt="" width={520} height={260} priority unoptimized={props.unoptimized(hero.image)} />
            </div>
          )}
          <div className="pl-in">
            <div className="pl-top">{logo}{name}</div>
            <div className="pl-sub">
              {wholesale ? priceListString("wholesale", locale) : priceListString("today", locale, { day: "" }).replace(/[،,]\s*$/, "")}
              <i />
              {day}
            </div>
            {lock}
            {groupPriceList(entries).map((group, _, groups) => (
              <section key={group.category ?? ""}>
                {group.category && groups.length > 1 && <h2 className="pl-group">{group.category}</h2>}
                {group.entries.map((entry) => (
                  <div key={entry.id} className={entry.soldOut ? "pl-row pl-out" : "pl-row"}>
                    {props.link(entry, "pl-link pl-who", <Who entry={entry} locale={locale} />)}
                    <EntryPrice entry={entry} locale={locale} />
                    {props.add(entry)}
                  </div>
                ))}
              </section>
            ))}
            {empty}
          </div>
        </>
      ) : (
        <>
          <div className="pl-top">
            {logo}
            {name}
            <p className="pl-sub">{heading}</p>
            {look === "shanasheel" && lock}
          </div>
          {look === "poster" && lock}
          {empty}
          <div className="pl-grid">
            {entries.map((entry, i) =>
              look === "shanasheel" ? (
                <div key={entry.id} className={entry.soldOut ? "pl-item pl-out" : "pl-item"}>
                  <div className="pl-arch">
                    {props.link(entry, "pl-link", <Photo entry={entry} width={180} unoptimized={props.unoptimized} first={i < 4} />)}
                    <EntryPrice entry={entry} locale={locale} />
                    <div className="pl-add">{props.add(entry)}</div>
                  </div>
                  <Who entry={entry} locale={locale} />
                </div>
              ) : (
                <div key={entry.id} className={entry.soldOut ? "pl-tile pl-out" : "pl-tile"}>
                  {props.link(
                    entry,
                    "pl-link",
                    <>
                      <span className="pl-round"><Photo entry={entry} width={i === 0 ? 230 : 110} unoptimized={props.unoptimized} first={i < 3} /></span>
                      <Who entry={entry} locale={locale} />
                      <EntryPrice entry={entry} locale={locale} />
                    </>,
                  )}
                  <div className="pl-add">{props.add(entry)}</div>
                </div>
              ),
            )}
          </div>
        </>
      )}
      {bar && <div className="pl-bar">{bar}</div>}
    </div>
  );
}

function Who({ entry, locale }: { entry: PriceListEntry; locale: PriceListSheet["locale"] }) {
  const detail = entryDetail(entry, locale);
  return (
    <>
      <span className="pl-name">{entry.name}</span>
      {detail && <span className="pl-detail">{detail}</span>}
    </>
  );
}

function Photo({ entry, width, unoptimized, first }: { entry: PriceListEntry; width: number; unoptimized: (src: string) => boolean; first: boolean }) {
  return entry.image ? (
    <Image src={entry.image} alt="" width={width} height={width} loading={first ? "eager" : "lazy"} unoptimized={unoptimized(entry.image)} />
  ) : (
    <EntryLetter name={entry.name} />
  );
}
