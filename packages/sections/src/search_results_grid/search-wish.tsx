"use client";

// What an empty search shows: the store does not have it, what is close to
// it, and a place to say what the shopper wants, which reaches the merchant.

import { useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import type { Product } from "../types";
import { FindingForm, type FindingSent } from "../helpers/finding-form";
import { findingString } from "../helpers/finding-strings";
import { MaterialIcon, WhatsAppButton } from "../helpers/primitives";
import { ProductStrip } from "../helpers/product-strip";
import { readingRowClass, readingTextClass } from "../helpers/reading";
import { cn } from "../helpers/utils";

export function SearchWish({
  query,
  emptyMessage,
  searchedFor,
  near,
  allProducts,
  whatsapp,
  tenantId,
  locale,
}: {
  query: string;
  emptyMessage: string;
  searchedFor: string;
  near: { products: Product[]; close: boolean };
  allProducts: { href: string; label: string };
  whatsapp: { href: string; label: string } | null;
  tenantId: string;
  locale: LocaleCode;
}) {
  const [sent, setSent] = useState<FindingSent | null>(null);
  const side = readingTextClass(locale);
  // Not through cn: it takes the text-bk-chapter size for a second colour.
  const title = `font-bk-display text-bk-chapter font-black text-bk-ink text-balance ${side}`;
  return (
    <div className="mx-auto max-w-2xl">
      <p data-i18n-field="empty_state_message_i18n" className={title}>{emptyMessage}</p>
      <p className={cn("mt-1 font-bk-body text-sm text-bk-ink-soft", side)}>{searchedFor}: "{query}"</p>

      {near.products.length > 0 ? (
        <div className="mt-bk-md">
          <div className={cn("mb-3 flex items-baseline justify-between gap-3", readingRowClass(locale))}>
            <h2 className={cn("font-bk-body text-base font-bold text-bk-ink", side)}>
              {findingString(near.close ? "nearTitle" : "someTitle", locale)}
            </h2>
            <a href={allProducts.href} className="-my-3 flex min-h-11 shrink-0 items-center font-bk-body text-sm font-bold text-bk-ink underline underline-offset-4">
              {allProducts.label}
            </a>
          </div>
          <ProductStrip products={near.products} locale={locale} size="sm" />
        </div>
      ) : null}

      <div
        className="mt-bk-md p-4"
        style={{ backgroundColor: "var(--bk-surface-alt, #f7f4ee)", borderRadius: "var(--bk-radius-card, 1rem)" }}
      >
        {sent ? (
          <div role="status" className={cn("flex items-start gap-3", readingRowClass(locale))}>
            <MaterialIcon name="check_circle" className="text-3xl text-bk-ink" />
            <div className={side}>
              <p className="font-bk-body text-base font-bold text-bk-ink">{findingString("wishDone", locale)}</p>
              {sent.hasPhone ? (
                <p className="mt-0.5 font-bk-body text-sm text-bk-ink-soft">{findingString("wishDonePhone", locale)}</p>
              ) : null}
            </div>
          </div>
        ) : (
          <>
            <h2 className={title}>{findingString("wishTitle", locale)}</h2>
            <p className={cn("mb-4 mt-0.5 font-bk-body text-sm text-bk-ink-soft", side)}>{findingString("wishBody", locale)}</p>
            <FindingForm
              endpoint="/api/wishes"
              payload={{ tenant_id: tenantId, searched: query }}
              textName="wanted"
              initialText={query}
              maxLength={300}
              words={{ text: "wishField", phone: "wishPhone", send: "wishSend" }}
              locale={locale}
              onSent={setSent}
            />
          </>
        )}
      </div>

      {whatsapp ? (
        <div className="mt-bk-md text-center">
          <WhatsAppButton href={whatsapp.href} tone="outline">{whatsapp.label}</WhatsAppButton>
        </div>
      ) : null}
    </div>
  );
}
