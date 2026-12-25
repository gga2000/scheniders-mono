"use client";

import { useId, useState } from "react";
import { GIFT_MESSAGE_MAX, GIFT_OCCASION_LABELS, resolveI18n, type GiftOccasionId, type LocaleCode } from "@scheniders/shared";
import { useGiftFlow } from "../../../helpers/gift-flow-store";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Price } from "../shell/price";
import { ProductPhoto } from "../shell/product-photo";
import type { ProductTile } from "../shell/product-tile";
import { t4String } from "../shell/strings";
import { Title } from "../shell/title";
import { CARD_WRITER_CSS } from "./card-writer.styles";

export interface CardLine {
  occasion: GiftOccasionId;
  text: string;
}

/** How large the words are set: a few fill the card, many still fit it. */
const sizeOf = (length: number) => (length <= 34 ? "l" : length <= 76 ? "m" : "s");

/** The gift's card, written before the gift is chosen: the shopper types
 *  straight on the paper, or taps a line and watches it being written. */
export function CardWriterClient({
  heading,
  giftsLabel,
  lines,
  gifts,
  locale,
}: {
  heading: string;
  giftsLabel: string;
  lines: CardLine[];
  gifts: ProductTile[];
  locale: LocaleCode;
}) {
  const occasions = [...new Set(lines.map((l) => l.occasion))];
  const [occasion, setOccasion] = useState<GiftOccasionId | null>(occasions[0] ?? null);
  const [text, setText] = useState(lines[0]?.text ?? "");
  // Counts the lines written for the shopper: each is drawn as handwriting.
  const [written, setWritten] = useState(0);
  const inputId = useId();
  const flowOnPage = useGiftFlow((s) => s.mounted > 0);
  const openFlow = useGiftFlow((s) => s.open);

  const write = (line: string) => {
    setText(line);
    setWritten((n) => n + 1);
  };
  const choose = (id: GiftOccasionId) => {
    setOccasion(id);
    // A line of the shopper's own is never written over.
    const own = text !== "" && !lines.some((l) => l.text === text);
    const first = lines.find((l) => l.occasion === id);
    if (first && !own) write(first.text);
  };

  return (
    <section className={cn("t4cw", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="card-writer" css={CARD_WRITER_CSS} />
      {heading && <Title text={heading} field="heading_i18n" />}
      {occasions.length > 1 && (
        <div className="t4cw-days">
          {occasions.map((id) => (
            <button key={id} type="button" aria-pressed={id === occasion} onClick={() => choose(id)}>
              {resolveI18n(GIFT_OCCASION_LABELS[id], locale)}
            </button>
          ))}
        </div>
      )}
      <div className="t4cw-card" data-size={sizeOf(text.length)}>
        <span className="t4cw-ribbon" aria-hidden="true" />
        <label className="sr-only" htmlFor={inputId}>
          {t4String("card_label", locale)}
        </label>
        {/* The words lie twice in one grid cell: the hidden copy gives the
            field its height, so they stay in the middle of the card. */}
        <div className="t4cw-words" key={written} data-written={written > 0 || undefined}>
          <span aria-hidden="true">{text || t4String("card_hint", locale)}&nbsp;</span>
          <textarea
            id={inputId}
            data-own-focus
            value={text}
            rows={1}
            maxLength={GIFT_MESSAGE_MAX}
            placeholder={t4String("card_hint", locale)}
            onChange={(e) => setText(e.target.value.replace(/\n+/g, " "))}
          />
        </div>
      </div>
      <div className="t4cw-lines" role="group" aria-label={t4String("card_lines", locale)}>
        {lines
          .filter((l) => l.occasion === occasion)
          .map((l) => (
            <button key={l.text} type="button" aria-pressed={l.text === text} onClick={() => write(l.text)}>
              {l.text}
            </button>
          ))}
      </div>
      {gifts.length > 0 && (
        <div className="t4cw-gifts">
          {giftsLabel && <h3 data-i18n-field="gifts_label_i18n">{giftsLabel}</h3>}
          <ul>
            {gifts.map((gift) => {
              const inside = (
                <>
                  <span className="t4cw-shot">
                    <ProductPhoto of={gift} sizes="(max-width: 899px) 30vw, 11rem" />
                  </span>
                  <b>{gift.name}</b>
                  <Price price={gift.price} compareAt={gift.compareAt} locale={locale} />
                </>
              );
              return (
                <li key={gift.id}>
                  {flowOnPage && !gift.byVariant ? (
                    <button type="button" onClick={() => openFlow(gift.id, occasion, text.trim())}>
                      {inside}
                    </button>
                  ) : (
                    <StoreLink href={gift.href}>{inside}</StoreLink>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
