"use client";

import { useRef, useState, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPriceParts } from "../../../helpers/format";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Price } from "../shell/price";
import { ProductPhoto } from "../shell/product-photo";
import type { ProductTile } from "../shell/product-tile";
import { t4String } from "../shell/strings";
import { useAddAll } from "../shell/use-add-all";
import { Title } from "../shell/title";
import { GUEST_TABLE_CSS } from "./guest-table.styles";
import { Scallop } from "./scallop";
import { LAID, plateSize, RING, seatAngle, SEATS } from "./seats";

interface Plate {
  key: number;
  item: ProductTile;
}

/** The guests' table from above: a tap sets a plate on it, the others move
 *  round to make room, and the middle keeps the bill. */
export function GuestTableClient({
  heading,
  body,
  sweets,
  start,
  locale,
}: {
  heading: string;
  body: string;
  sweets: ProductTile[];
  start: string[];
  locale: LocaleCode;
}) {
  const rtl = readsRtl(locale);
  const nextKey = useRef(start.length);
  const [plates, setPlates] = useState<Plate[]>(() =>
    start.flatMap((id, key) => {
      const item = sweets.find((s) => s.id === id);
      return item ? [{ key, item }] : [];
    }),
  );
  const [served, setServed] = useState(false);
  const addAll = useAddAll();

  const counts = new Map<string, number>();
  for (const { item } of plates) counts.set(item.id, (counts.get(item.id) ?? 0) + 1);
  const total = formatPriceParts(plates.reduce((sum, p) => sum + p.item.price, 0), locale);
  // Empty plates wait in the seats still free, so the table is always laid.
  const laid = Math.max(LAID, plates.length);
  const plate = plateSize(laid);
  const full = plates.length >= SEATS;

  const serve = (item: ProductTile) => {
    setPlates([...plates, { key: nextKey.current++, item }]);
    setServed(false);
  };
  const buy = () => {
    addAll(sweets.flatMap((item) => (counts.has(item.id) ? [{ item, qty: counts.get(item.id) ?? 0 }] : [])));
    setPlates([]);
    setServed(true);
  };

  return (
    <section className={cn("t4gt", rtl && "[direction:rtl]")}>
      <LookStyle id="guest-table" css={GUEST_TABLE_CSS} />
      <div className="t4gt-words">
        {heading && <Title text={heading} field="heading_i18n" />}
        {body && <p data-i18n-field="body_i18n">{body}</p>}
      </div>
      <div className="t4gt-table" style={{ "--plate": `${plate}%`, "--ring": `${(-RING / plate) * 100}%` } as CSSProperties}>
        <Scallop bumps={36} className="t4gt-cloth" />
        {Array.from({ length: laid - plates.length }, (_, i) => (
          <i
            key={`free-${i}`}
            className="t4gt-plate t4gt-free"
            style={{ "--a": `${seatAngle(plates.length + i, laid, rtl)}deg` } as CSSProperties}
          />
        ))}
        {plates.map(({ key, item }, i) => (
          <button
            key={key}
            type="button"
            className="t4gt-plate"
            style={{ "--a": `${seatAngle(i, laid, rtl)}deg` } as CSSProperties}
            onClick={() => setPlates(plates.filter((p) => p.key !== key))}
            aria-label={t4String("take_off", locale, { name: item.name })}
          >
            <span>
              <ProductPhoto of={item} sizes="(max-width: 899px) 33vw, 14rem" />
            </span>
          </button>
        ))}
        <div className="t4gt-bill" role="status" style={{ "--digits": total.amount.length } as CSSProperties}>
          {plates.length > 0 ? (
            <>
              <bdi>{total.amount}</bdi>
              <small>{total.currency}</small>
            </>
          ) : (
            <span>{t4String(served ? "added_all" : "table_empty", locale)}</span>
          )}
        </div>
      </div>
      <div className="t4gt-side">
        <ul>
          {sweets.map((item) => {
            const n = counts.get(item.id) ?? 0;
            return (
              <li key={item.id}>
                <button type="button" onClick={() => serve(item)} disabled={full || n >= item.left}>
                  <span className="t4gt-pick">
                    <span>
                      <ProductPhoto of={item} sizes="96px" />
                    </span>
                    <b key={n}>{n > 0 ? n : <MaterialIcon name="add" className="text-xl" />}</b>
                  </span>
                  <span>{item.name}</span>
                  <Price price={item.price} locale={locale} />
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className="t4gt-go" onClick={buy} disabled={plates.length === 0}>
          {t4String("add_table", locale)}
        </button>
      </div>
    </section>
  );
}
