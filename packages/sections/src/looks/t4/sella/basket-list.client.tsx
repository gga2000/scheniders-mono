"use client";

import { useId, useMemo, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPrice } from "../../../helpers/format";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { EARLY_FORM } from "../../../helpers/early-form";
import { useEarlyFormInput } from "../../../helpers/use-early-form-input";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Photo } from "../shell/photo";
import { Price } from "../shell/price";
import { ProductPhoto } from "../shell/product-photo";
import { splitList } from "../shell/split-list";
import { t4String } from "../shell/strings";
import { useAddAll } from "../shell/use-add-all";
import { Title } from "../shell/title";
import { BASKET_LIST_CSS } from "./basket-list.styles";
import { amountIn, matchLine, type ListItem } from "./match-list";

/** One field over a photo of the season's fruit: the shopper writes what the
 *  house needs, each thing finds its product and price in the sheet above
 *  the field, and one button takes all of it. */
export function BasketListClient({
  heading,
  placeholder,
  photo,
  widePhoto,
  items,
  tries,
  locale,
}: {
  heading: string;
  placeholder: string;
  photo: string;
  widePhoto: string;
  items: ListItem[];
  tries: string[];
  locale: LocaleCode;
}) {
  const [lines, setLines] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [added, setAdded] = useState(false);
  const inputId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const addAll = useAddAll();
  // The first thing on the page: a line written on a slow phone, before the
  // page is ready, still lands on the paper.
  useEarlyFormInput(formRef);

  const rows = useMemo(
    () => lines.map((line) => ({ line, item: matchLine(line, items), qty: amountIn(line) })),
    [lines, items],
  );
  const buying = rows.flatMap(({ item, qty }) =>
    item && item.left > 0 && !item.byVariant ? [{ item, qty: Math.min(qty, item.left) }] : [],
  );
  const total = buying.reduce((sum, { item, qty }) => sum + item.price * qty, 0);

  const write = (text: string) => {
    const next = splitList(text).filter((line) => !lines.includes(line));
    if (next.length > 0) setLines([...lines, ...next]);
    setDraft("");
    setAdded(false);
  };

  const buyAll = () => {
    addAll(buying);
    // What could not be added stays on the paper.
    setLines(rows.filter((r) => !buying.some((b) => b.item === r.item)).map((r) => r.line));
    setAdded(true);
  };

  return (
    <section className={cn("t4bl", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="basket-list" css={BASKET_LIST_CSS} />
      {photo && (
        <div className="t4bl-photo">
          <Photo src={photo} alt="" priority sizes="(max-width: 639px) 100vw, 1px" className="t4bl-tall object-cover" />
          <Photo src={widePhoto || photo} alt="" priority sizes="(max-width: 639px) 1px, 100vw" className="t4bl-wide object-cover" />
        </div>
      )}
      <Title as="h1" text={heading} field="heading_i18n" />
      <div className="t4bl-pad">
        <div className="t4bl-sheet">
          {rows.length > 0 && (
            <ul className="t4bl-lines">
              {rows.map(({ line, item, qty }) => (
                <li key={line} className={cn("t4bl-line", !item && "t4bl-miss")}>
                  <button
                    type="button"
                    onClick={() => setLines(lines.filter((l) => l !== line))}
                    aria-label={`${t4String("remove_line", locale)}: ${line}`}
                  >
                    <MaterialIcon name="close" className="text-lg" />
                  </button>
                  {item && (
                    <span className="t4bl-thumb">
                      <ProductPhoto of={item} sizes="50px" />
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
          )}
          <form
            ref={formRef}
            {...EARLY_FORM}
            suppressHydrationWarning // data-early-submit (helpers/early-form)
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
              data-own-focus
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
          {(rows.length > 0 || added) && (
            <button type="button" className="t4bl-go" onClick={buyAll} disabled={buying.length === 0}>
              <span aria-live="polite">{t4String(added && buying.length === 0 ? "added_all" : "add_all", locale)}</span>
              {buying.length > 0 && <bdi>{formatPrice(total, locale)}</bdi>}
            </button>
          )}
        </div>
        {rows.length === 0 && (
          <div className="t4bl-tries">
            {tries.map((t) => (
              <button key={t} type="button" onClick={() => write(t)}>
                <MaterialIcon name="add" className="text-xl" />
                {t}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
