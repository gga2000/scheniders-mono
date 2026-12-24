"use client";

import { useId, useMemo, useState } from "react";
import { pixelContentsFromItems, type LocaleCode } from "@scheniders/shared";
import { useCart } from "../../../helpers/cart-store";
import { formatPrice } from "../../../helpers/format";
import { trackPixel } from "../../../helpers/pixels";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Photo } from "../shell/photo";
import { Price } from "../shell/price";
import { t4String } from "../shell/strings";
import { BASKET_LIST_CSS } from "./basket-list.styles";
import { amountIn, matchLine, splitList, type ListItem } from "./match-list";

/** The shopping list as people really write it: a line per thing, each
 *  matched to a product as it is written, then one button for all of it. */
export function BasketListClient({
  heading,
  placeholder,
  photo,
  items,
  tries,
  locale,
}: {
  heading: string;
  placeholder: string;
  photo: string;
  items: ListItem[];
  tries: string[];
  locale: LocaleCode;
}) {
  const [lines, setLines] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [added, setAdded] = useState(false);
  const inputId = useId();
  const addItem = useCart((s) => s.addItem);

  const rows = useMemo(
    () => lines.map((line) => ({ line, item: matchLine(line, items), qty: amountIn(line) })),
    [lines, items],
  );
  const buying = rows.flatMap(({ item, qty }) =>
    item && item.left > 0 && !item.byVariant ? [{ item, qty: Math.min(qty, item.left) }] : [],
  );
  const total = buying.reduce((sum, { item, qty }) => sum + item.price * qty, 0);
  const left = tries.filter((t) => !lines.includes(t));

  const write = (text: string) => {
    const next = splitList(text).filter((line) => !lines.includes(line));
    if (next.length > 0) setLines([...lines, ...next]);
    setDraft("");
    setAdded(false);
  };

  const buyAll = () => {
    for (const { item, qty } of buying) {
      addItem({
        product_id: item.id,
        variant_id: null,
        name: item.name,
        variant_name: null,
        price: item.price,
        quantity: qty,
        image_url: item.image,
        base_price: item.price,
      });
    }
    trackPixel(
      "AddToCart",
      pixelContentsFromItems(buying.map(({ item, qty }) => ({ product_id: item.id, price: item.price, quantity: qty }))),
    );
    // What could not be added stays on the paper.
    setLines(rows.filter((r) => !buying.some((b) => b.item === r.item)).map((r) => r.line));
    setAdded(true);
  };

  return (
    <section className={cn("t4bl", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="basket-list" css={BASKET_LIST_CSS} />
      {photo && (
        <div className="t4bl-photo">
          <Photo src={photo} alt="" priority sizes="100vw" />
        </div>
      )}
      <div className="t4bl-pad">
        <h1 data-i18n-field="heading_i18n">{heading}</h1>
        <div className="t4bl-sheet">
          <ul>
            {rows.map(({ line, item, qty }) => (
              <li key={line} className={cn("t4bl-line", !item && "t4bl-miss")}>
                <button
                  type="button"
                  onClick={() => setLines(lines.filter((l) => l !== line))}
                  aria-label={`${t4String("remove_line", locale)}: ${line}`}
                >
                  <MaterialIcon name="close" className="text-lg" />
                </button>
                {item?.image && (
                  <span className="t4bl-thumb">
                    <Photo src={item.image} alt="" sizes="48px" className="object-contain" />
                  </span>
                )}
                <span className="t4bl-what">
                  {item?.name ?? line} {qty > 1 && item && <small>× {qty}</small>}
                </span>
                {!item && <span className="t4bl-say">{t4String("not_found", locale)}</span>}
                {item && item.left === 0 && <span className="t4bl-say">{t4String("sold_out", locale)}</span>}
                {item && item.left > 0 && <Price price={item.price * qty} locale={locale} />}
              </li>
            ))}
          </ul>
          <form
            className="t4bl-new"
            onSubmit={(e) => {
              e.preventDefault();
              write(draft);
            }}
          >
            <label className="sr-only" htmlFor={inputId}>
              {placeholder}
            </label>
            <input
              id={inputId}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              // A list copied from a chat becomes one line per thing.
              onPaste={(e) => {
                const text = e.clipboardData.getData("text");
                if (splitList(text).length < 2) return;
                e.preventDefault();
                write(text);
              }}
              placeholder={placeholder}
              autoComplete="off"
              enterKeyHint="done"
            />
            <button type="submit" aria-label={t4String("add_line", locale)}>
              <MaterialIcon name="add" className="text-3xl" />
            </button>
          </form>
        </div>
        {left.length > 0 && (
          <div className="t4bl-tries">
            {left.map((t) => (
              <button key={t} type="button" onClick={() => write(t)}>
                {t}
              </button>
            ))}
          </div>
        )}
        <button type="button" className="t4bl-go" onClick={buyAll} disabled={buying.length === 0}>
          <span aria-live="polite">{t4String(added && buying.length === 0 ? "added_all" : "add_all", locale)}</span>
          {buying.length > 0 && <bdi className="tabular-nums">{formatPrice(total, locale)}</bdi>}
        </button>
      </div>
    </section>
  );
}
