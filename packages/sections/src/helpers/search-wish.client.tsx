"use client";

// What an empty search shows: the store does not have it, what is close to
// it, and a place to say what the shopper wants, which reaches the merchant.

import { useMemo, useState } from "react";
import { isBookableService } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import type { Product } from "../types";
import { FindingForm, type FindingSent } from "./finding-form";
import { findingString, type FindingString } from "./finding-strings";
import { MaterialIcon, WhatsAppButton } from "./primitives";
import { nearMatches } from "./product-search";
import { ProductStrip } from "./product-strip";
import { readingRowClass, readingTextClass } from "./reading";
import { isBuyable } from "./stock";
import { cn } from "./utils";
import { useVoice } from "./voice";

/** Close products offered before the form. */
const NEAR_SHOWN = 3;
/** The longest search and wish that /api/wishes takes. */
const SEARCHED_MAX = 200;
const WANTED_MAX = 300;

export interface SearchWishProps {
  query: string;
  /** Every product the store shows, to find what is close to the search. */
  products: readonly Product[];
  emptyMessage: string;
  /** The setting that holds `emptyMessage`, when a merchant can edit it. */
  messageField?: string;
  /** «دوّرت على», for a page whose search box does not already say it. */
  searchedFor?: string;
  /** The way back to every product: another page, or this one uncovered. */
  allProducts: { label: string; href: string } | { label: string; onPress: () => void };
  whatsapp: { href: string; label: string } | null;
  tenantId: string;
  locale: LocaleCode;
  /** The photos' `sizes`, where a look shows the close products larger. */
  nearSizes?: string;
}

export function SearchWish({ query, products, emptyMessage, messageField, searchedFor, allProducts, whatsapp, tenantId, locale, nearSizes }: SearchWishProps) {
  // Kept with the search it answered: the next search starts a new request.
  const [sent, setSent] = useState<(FindingSent & { query: string }) | null>(null);
  const near = useMemo(
    () => nearMatches(products.filter((p) => isBookableService(p) || isBuyable(p)), query, NEAR_SHOWN, locale),
    [products, query, locale],
  );
  const side = readingTextClass(locale);
  const voice = useVoice();
  const say = (key: FindingString) => voice(findingString(key, locale));
  // Not through cn: it takes the text-bk-chapter size for a second colour.
  const title = `font-bk-display text-bk-chapter font-black text-bk-ink text-balance ${side}`;
  const allClass = "-my-3 flex min-h-11 shrink-0 items-center font-bk-body text-sm font-bold text-bk-ink underline underline-offset-4";
  return (
    <div data-search-wish className="mx-auto max-w-2xl">
      <p role="status" data-i18n-field={messageField} className={title}>{emptyMessage}</p>
      {searchedFor ? <p className={cn("mt-1 font-bk-body text-sm text-bk-ink-soft", side)}>{searchedFor}: "{query}"</p> : null}

      {near.products.length > 0 ? (
        <div className="mt-bk-md">
          <div className={cn("mb-3 flex items-baseline justify-between gap-3", readingRowClass(locale))}>
            <h2 className={cn("font-bk-body text-base font-bold text-bk-ink", side)}>
              {say(near.close ? "nearTitle" : "someTitle")}
            </h2>
            {"href" in allProducts ? (
              <a href={allProducts.href} className={allClass}>{allProducts.label}</a>
            ) : (
              <button type="button" onClick={allProducts.onPress} className={allClass}>{allProducts.label}</button>
            )}
          </div>
          <ProductStrip products={near.products} locale={locale} size="sm" layout="row" sizes={nearSizes} />
        </div>
      ) : null}

      <div
        className="mt-bk-md p-4"
        style={{ backgroundColor: "var(--bk-surface-alt, #f7f4ee)", borderRadius: "var(--bk-radius-card, 1rem)" }}
      >
        {sent?.query === query ? (
          <div role="status" className={cn("flex items-start gap-3", readingRowClass(locale))}>
            <MaterialIcon name="check_circle" className="text-3xl text-bk-ink" />
            <div className={side}>
              <p className="font-bk-body text-base font-bold text-bk-ink">{say("wishDone")}</p>
              {sent.hasPhone ? (
                <p className="mt-0.5 font-bk-body text-sm text-bk-ink-soft">{say("wishDonePhone")}</p>
              ) : null}
            </div>
          </div>
        ) : (
          <>
            <h2 className={title}>{say("wishTitle")}</h2>
            <p className={cn("mb-4 mt-0.5 font-bk-body text-sm text-bk-ink-soft", side)}>{say("wishBody")}</p>
            <FindingForm
              endpoint="/api/wishes"
              payload={{ tenant_id: tenantId, searched: query.slice(0, SEARCHED_MAX) }}
              textName="wanted"
              initialText={query.slice(0, WANTED_MAX)}
              maxLength={WANTED_MAX}
              words={{ text: "wishField", phone: "wishPhone", send: "wishSend" }}
              locale={locale}
              onSent={(done) => setSent({ ...done, query })}
            />
          </>
        )}
        {/* On the box, not under it: a kit without outlines draws this button
            in the page's own colour. */}
        {whatsapp ? (
          <WhatsAppButton href={whatsapp.href} shape="field" fullWidth className="mt-3">{whatsapp.label}</WhatsAppButton>
        ) : null}
      </div>
    </div>
  );
}
