"use client";

import { useEffect, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Photo } from "../shell/photo";
import { Price } from "../shell/price";
import { ProductPhoto } from "../shell/product-photo";
import type { ProductTile } from "../shell/product-tile";
import { Title } from "../shell/title";
import { STAGE_CSS } from "./bouquet-stage.styles";
import { useMood, type Mood } from "./mood-store";

export interface Bouquet {
  occasion: string;
  label: string;
  word: string;
  line: string;
  /** Where the merchant's words for it are kept. */
  field: string;
  image: string;
  mood: Mood;
  gifts: ProductTile[];
}

/** One bouquet at a time over its own colour. Choosing an occasion on the
 *  ribbon changes the flowers, the word behind them, the shop's ground and
 *  the gifts underneath. */
export function BouquetStageClient({ bouquets, cta, locale }: { bouquets: Bouquet[]; cta: { label: string; href: string } | null; locale: LocaleCode }) {
  const [at, setAt] = useState(0);
  // Only the first bouquet is needed to open the page; the others wait
  // until it has loaded.
  const [all, setAll] = useState(false);
  const setMood = useMood((s) => s.set);
  const now = bouquets[at] ?? bouquets[0];
  const mood = now?.mood ?? null;

  useEffect(() => {
    const late = window.setTimeout(() => setAll(true), 1200);
    return () => window.clearTimeout(late);
  }, []);
  useEffect(() => {
    setMood(mood);
    return () => setMood(null);
  }, [mood, setMood]);

  if (!now) return null;
  return (
    <section className={cn("t4bs", readsRtl(locale) && "[direction:rtl]")} data-mood={now.mood}>
      <LookStyle id="bouquet-stage" css={STAGE_CSS} />
      <div className="t4bs-stage">
        <Title key={at} as="h1" className="t4bs-word" text={now.word} field={`${now.field}.word_i18n`} />
        {bouquets.map((b, i) =>
          b.image && (i === at || all) ? (
            <div key={b.occasion} className="t4bs-flowers" data-on={i === at || undefined}>
              <Photo src={b.image} alt="" priority={i === 0} sizes="(max-width: 899px) 108vw, 60vw" className="object-contain object-bottom" />
            </div>
          ) : null,
        )}
      </div>
      {bouquets.length > 1 && (
        <div className="t4bs-ribbon">
          {bouquets.map((b, i) => (
            <button key={b.occasion} type="button" aria-pressed={i === at} onClick={() => { setAll(true); setAt(i); }}>
              {b.label}
            </button>
          ))}
        </div>
      )}
      <div className="t4bs-under">
        <div className="t4bs-line">
          {now.line && <p data-i18n-field={`${now.field}.line_i18n`}>{now.line}</p>}
          {cta && (
            <StoreLink href={cta.href} data-i18n-field="cta_label_i18n">
              {cta.label}
            </StoreLink>
          )}
        </div>
        {now.gifts.length > 0 && (
          <ul key={at} className="t4bs-gifts">
            {now.gifts.map((g) => (
              <li key={g.id}>
                <StoreLink href={g.href}>
                  <span className="t4bs-thumb">
                    <ProductPhoto of={g} sizes="64px" />
                  </span>
                  <span>
                    <b>{g.name}</b>
                    <Price price={g.price} compareAt={g.compareAt} locale={locale} />
                  </span>
                </StoreLink>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
