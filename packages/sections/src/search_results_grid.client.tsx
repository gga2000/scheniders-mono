// =====================================================================
// Section — search_results_grid
// =====================================================================
// Renders product search results. The query arrives server-side as
// `ctx.runtime.search_query` (the storefront /search route copies `?q=`
// into the runtime), so the SSR pass already paints the filtered list —
// no flash of the full catalogue, no layout shift after hydration
// (P0-7 / P2-27). Matches every whitespace-separated token against
// product `name`, `sku` and (when present) `description`. A plain GET
// search form sits at the top so the page works without a header search
// (and without JS); it is prefilled with the current query.
// =====================================================================
// Client half of `search_results_grid` — the component (hooks / browser APIs). The
// schema, defaults and registry entry live in `./search_results_grid.tsx` so the
// definition is server-safe; only this module ships to the browser.
// =====================================================================

"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { useSearchParams } from "next/navigation";
import { isBookableService, matchesAllTokens, resolveI18n, searchTokens, tidySearchQuery } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import { ChunkyButton, ChunkyLink, MaterialIcon, Section, WhatsAppButton } from "./helpers/primitives";
import { SchneidersProductCard } from "./helpers/product-card";
import { PricePillCard } from "./helpers/price-pill-card";
import { isBuyable } from "./helpers/stock";
import { useStoreBase } from "./helpers/store-context";
import { LiveResults } from "./helpers/live-results";
import { inAnswerOrder, searchEntries } from "./helpers/live-search";
import { readingRowClass, readingTextClass, readsRtl } from "./helpers/reading";
import { FIELD_BORDER, cn } from "./helpers/utils";
import { formatCount } from "./helpers/format";
import { resolveTenantWhatsapp, whatsappDigits } from "./helpers/whatsapp";
import type { SectionRenderContext } from "./_types";
import type { Product } from "./types";
import { filterByQuery, searchableNames } from "./helpers/product-search";
import type { Props } from "./search_results_grid";
import { SearchWish } from "./helpers/search-wish.client";
import { withCurrentSearchCopy } from "./search_results_grid.copy";

const STRINGS = {
  searchLabel: { en: "Search products", ar: "دوّر على منتج", ku: "بۆ بەرهەم بگەڕێ" },
  searchButton: { en: "Search", ar: "بحث", ku: "گەڕان" },
  results: { en: "Results", ar: "النتائج", ku: "ئەنجامەکان" },
  searchedFor: { en: "You searched for", ar: "دوّرت على", ku: "گەڕایت بۆ" },
  allProducts: { en: "All products", ar: "شوف كل المنتجات", ku: "هەموو بەرهەمەکان" },
  helpTitle: {
    en: "Can't find what you want?",
    ar: "ما لكيت اللي تدوّر عليه؟",
    ku: "ئەوەی دەتەوێت نادۆزیتەوە؟",
  },
  helpBody: {
    en: "Send us its name on WhatsApp and we'll help you find it.",
    ar: "دزّلنا اسمه واتساب ونساعدك تلكاه.",
    ku: "تیمی یارمەتیدەرمان ئامادەیە یارمەتیت بدات پارچەی تەواو بدۆزیتەوە.",
  },
  askUs: { en: "Ask us", ar: "اسألنا", ku: "لێمان بپرسە" },
} as const;

const INK_BORDER =
  "var(--bk-border-thickness, 3px) solid var(--bk-ink, #1a1a1a)";

/**
 * Server-safe product search. Delegates to the shared matcher so this page
 * and the catalogue's own search box answer a query identically — and so
 * both get the Arabic normalization a bare `includes` lacks: this used to
 * fold case only, which meant "الاكثر" found nothing on a store whose
 * products are named "الأكثر". With the shopper's locale the matcher also
 * reads the merchant's attribute labels, so "عنبر" finds a perfume whose
 * note pyramid has amber in it.
 */
export function filterProductsByQuery(
  products: Product[],
  query: string,
  locale: LocaleCode = "ar",
): Product[] {
  const words = searchTokens(query);
  return inAnswerOrder(filterByQuery(products, query, locale), (p) => ({
    named: matchesAllTokens(searchableNames(p), words),
    buyable: isBookableService(p) || isBuyable(p),
  }));
}

function resultsLine(count: number, query: string, locale: LocaleCode): string {
  const line =
    locale === "en"
      ? formatCount(count, locale, {
          one: "{count} result for",
          other: "{count} results for",
        })
      : formatCount(count, locale, {
          one: "نتيجة واحدة لـ",
          two: "نتيجتين لـ",
          few: "{count} نتائج لـ",
          many: "{count} نتيجة لـ",
          other: "{count} نتيجة لـ",
        });
  return `${line} "${query}"`;
}

/** "Personal shopper" help card shown under the results (and the empty
 *  state) — a friendly WhatsApp escape hatch when search comes up short. */
function HelpCard({
  locale,
  phone,
}: {
  locale: LocaleCode;
  phone: string | null;
}) {
  return (
    <div
      className="mt-bk-md p-bk-lg text-center"
      style={{
        backgroundColor: "var(--bk-surface-alt, #f7f4ee)",
        border: INK_BORDER,
        borderRadius: "var(--bk-radius-card, 1rem)",
      }}
    >
      <h2 className="font-display font-black text-bk-h3 text-bk-ink text-balance">
        {resolveI18n(STRINGS.helpTitle, locale)}
      </h2>
      <p className="mt-bk-2xs font-body text-sm text-bk-ink-soft">
        {resolveI18n(STRINGS.helpBody, locale)}
      </p>
      {phone && (
        <WhatsAppButton
          href={`https://wa.me/${whatsappDigits(phone)}`}
          tone="outline"
          className="mt-bk-sm"
        >
          {resolveI18n(STRINGS.askUs, locale)}
        </WhatsAppButton>
      )}
    </div>
  );
}

export function SearchResultsGridClient({
  props: stored,
  ctx,
  takesRequests,
}: {
  props: Props;
  ctx: SectionRenderContext;
  /** An empty search can leave a request with the shop. */
  takesRequests: boolean;
}) {
  const props = withCurrentSearchCopy(stored);
  const locale = ctx.runtime.locale;
  const base = useStoreBase();
  const searchId = useId();
  const query = ctx.runtime.search_query?.trim() ?? "";
  const results = filterProductsByQuery(ctx.products, query, ctx.runtime.locale);

  // While the shopper types something new, its products show at once; the
  // answered page returns when the box is back to the answered words. On the
  // way back from a product the address holds the words that found it.
  const wordsInAddress = useSearchParams()?.get("q");
  const [draft, setDraft] = useState(wordsInAddress ?? query);
  const [answeredQuery, setAnsweredQuery] = useState(query);
  if (answeredQuery !== query) {
    setAnsweredQuery(query);
    setDraft(query);
  }
  // Letters typed before the page's scripts ran are only in the box.
  const boxRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (boxRef.current) setDraft(boxRef.current.value);
  }, []);
  const words = tidySearchQuery(draft);
  const typing = words !== "" && words !== query;
  const entries = useMemo(() => (typing ? searchEntries(ctx.products, locale) : []), [typing, ctx.products, locale]);

  const emptyMessage = resolveI18n(props.empty_state_message_i18n, locale);
  const phone = resolveTenantWhatsapp(ctx.tenant);
  const searchLabel = resolveI18n(STRINGS.searchLabel, locale);

  const mobileCols = props.cols_mobile === 1 ? "grid-cols-1" : "grid-cols-2";
  const desktopCols =
    props.cols_desktop === 2
      ? "sm:grid-cols-2"
      : props.cols_desktop === 3
        ? "sm:grid-cols-3"
        : "sm:grid-cols-4";

  /** A product opened from the list: the way back finds these words again. */
  const keepWords = (event: MouseEvent<HTMLAnchorElement>) => {
    const here = new URL(window.location.href);
    // The link to all of the results stays on this page.
    if (new URL(event.currentTarget.href).pathname === here.pathname) return;
    here.searchParams.set("q", words);
    window.history.replaceState(null, "", here);
  };

  // Plain GET form: works before hydration and without a header search. A new
  // answer draws a new box, which also puts the phone's keyboard away.
  const searchForm = (
    <form
      key={query}
      role="search"
      method="get"
      action={`${base}/search`}
      className={cn("mb-bk-md flex gap-bk-xs", readingRowClass(locale))}
    >
      <label htmlFor={searchId} className="sr-only">
        {searchLabel}
      </label>
      <input
        ref={boxRef}
        id={searchId}
        type="search"
        name="q"
        autoComplete="off"
        enterKeyHint="search"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={searchLabel}
        className={cn(
          "min-w-0 flex-1 px-3 py-3 font-body text-base [&::-webkit-search-cancel-button]:grayscale focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus",
          readingTextClass(locale),
          // The browser's clear button goes to the far end, off the first letter.
          readsRtl(locale) && "[direction:rtl]",
        )}
        style={{
          backgroundColor: "var(--bk-surface, #ffffff)",
          border: FIELD_BORDER,
          borderRadius: "var(--bk-radius-input, 0.75rem)",
          color: "var(--bk-ink, #1a1a1a)",
        }}
      />
      <ChunkyButton type="submit" bg="pink" size="md">
        <MaterialIcon name="search" className="text-xl" />
        <span className="sr-only sm:not-sr-only">
          {resolveI18n(STRINGS.searchButton, locale)}
        </span>
      </ChunkyButton>
    </form>
  );

  // The page's h1 — the results line is the meaningful title when a query
  // is present; otherwise the plain search label.
  const heading = query
    ? resultsLine(results.length, query, locale)
    : searchLabel;

  if (typing) {
    return (
      <Section density="dense">
        <h1 className="sr-only">{searchLabel}</h1>
        {searchForm}
        <LiveResults entries={entries} query={draft} locale={locale} onPick={keepWords} />
      </Section>
    );
  }

  // Nothing in this shop by that name: offer what is close, and take the
  // request, instead of ending there.
  if (results.length === 0 && query && takesRequests) {
    return (
      <Section density="dense">
        <h1 className="sr-only">{heading}</h1>
        {searchForm}
        <SearchWish
          query={query}
          products={ctx.products}
          emptyMessage={emptyMessage}
          messageField="empty_state_message_i18n"
          searchedFor={resolveI18n(STRINGS.searchedFor, locale)}
          allProducts={{ href: `${base}/products`, label: resolveI18n(STRINGS.allProducts, locale) }}
          whatsapp={phone ? { href: `https://wa.me/${whatsappDigits(phone)}`, label: resolveI18n(STRINGS.askUs, locale) } : null}
          tenantId={ctx.tenant.id}
          locale={locale}
        />
      </Section>
    );
  }

  if (results.length === 0) {
    return (
      <Section density="dense">
        <h1 className="sr-only">{heading}</h1>
        {searchForm}
        <div
          className="p-bk-xl text-center"
          style={{
            backgroundColor: "var(--bk-surface-alt, #f7f4ee)",
            border: INK_BORDER,
            borderRadius: "var(--bk-radius-card, 1rem)",
          }}
        >
          <p
            className="font-display font-black text-bk-h3 text-bk-ink text-balance"
            data-i18n-field="empty_state_message_i18n"
          >
            {emptyMessage}
          </p>
          {query && (
            <p className="mt-bk-xs font-body text-sm text-bk-ink-soft">
              {resolveI18n(STRINGS.searchedFor, locale)}: "{query}"
            </p>
          )}
          {/* One card, two ways on: the catalogue, or a person. */}
          <div className="mt-bk-md flex flex-col items-center gap-bk-xs">
            <ChunkyLink href={`${base}/products`} bg="cream" size="md">
              {resolveI18n(STRINGS.allProducts, locale)}
            </ChunkyLink>
            {phone && (
              <>
                <p className="mt-bk-xs font-body text-sm text-bk-ink-soft">
                  {resolveI18n(STRINGS.helpBody, locale)}
                </p>
                <WhatsAppButton href={`https://wa.me/${whatsappDigits(phone)}`} tone="outline">
                  {resolveI18n(STRINGS.askUs, locale)}
                </WhatsAppButton>
              </>
            )}
          </div>
        </div>
      </Section>
    );
  }

  return (
    <Section density="dense">
      <h1 className="sr-only">{heading}</h1>
      {searchForm}
      {query && (
        <p
          aria-live="polite"
          className={cn(readingTextClass(locale), "mb-bk-md font-label font-bold text-xs bk-caps tracking-[0.2em] text-bk-ink-soft tabular-nums")}
        >
          {heading}
        </p>
      )}
      <h2 className="sr-only">{resolveI18n(STRINGS.results, locale)}</h2>
      <div
        className={`grid ${mobileCols} ${desktopCols} gap-bk-sm sm:gap-bk-md`}
      >
        {results.map((p, i) =>
          props.card_style === "price_pill" ? (
            <PricePillCard
              key={p.id}
              product={p}
              locale={locale}
              priority={i < 4}
            />
          ) : (
            <SchneidersProductCard
              key={p.id}
              product={p}
              index={i}
              priority={i < 4}
              locale={locale}
              whatsappPhone={phone}
            />
          ),
        )}
      </div>
      <HelpCard locale={locale} phone={phone} />
    </Section>
  );
}
