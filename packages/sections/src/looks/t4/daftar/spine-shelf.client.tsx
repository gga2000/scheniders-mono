"use client";

import { useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Photo } from "../shell/photo";
import { Price } from "../shell/price";
import type { ProductTile } from "../shell/product-tile";
import { t4String } from "../shell/strings";
import { SPINE_CSS } from "./spine-shelf.styles";

/** Long enough for the pulled book to finish opening before it is centred. */
const OPEN_MS = 620;

/** Products standing on a shelf as book spines: tap one and it is pulled
 *  out, cover forward, with its name, price and page under the shelf. */
export function SpineShelfClient({ heading, line, books, locale }: { heading: string; line: string; books: ProductTile[]; locale: LocaleCode }) {
  const [at, setAt] = useState(Math.min(1, books.length - 1));
  const row = useRef<HTMLUListElement | null>(null);
  const book = books[at];

  const pull = (i: number) => {
    setAt(i);
    window.setTimeout(() => {
      const list = row.current;
      const item = list?.children[i];
      if (!list || !item) return;
      const a = list.getBoundingClientRect();
      const b = item.getBoundingClientRect();
      list.scrollBy({ left: b.left + b.width / 2 - (a.left + a.width / 2) });
    }, OPEN_MS);
  };

  return (
    <section className={cn("t4ss", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="spine-shelf" css={SPINE_CSS} />
      <h1 data-i18n-field="heading_i18n">{heading}</h1>
      {line && <p data-i18n-field="subheading_i18n">{line}</p>}
      <ul ref={row} className="t4ss-row">
        {books.map((b, i) => (
          <li key={b.id} className="t4ss-book" data-open={i === at || undefined}>
            {i === at ? (
              <StoreLink href={b.href} className="t4ss-cover" aria-label={b.name}>
                {b.image && <Photo src={b.image} alt="" priority={i === 1} sizes="(max-width: 899px) 248px, 336px" />}
              </StoreLink>
            ) : (
              <button type="button" onClick={() => pull(i)}>
                <span>{b.name}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
      {book && (
        <div className="t4ss-pick" aria-live="polite">
          <div>
            <h2>{book.name}</h2>
            <Price price={book.price} compareAt={book.compareAt} locale={locale} />
          </div>
          <StoreLink href={book.href}>{t4String("open_product", locale)}</StoreLink>
        </div>
      )}
    </section>
  );
}
