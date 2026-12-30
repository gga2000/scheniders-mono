"use client";

// What a search box shows under itself while the shopper types: the
// products that match, with photo and price, and the way to all of them.

import type { MouseEvent } from "react";
import Image from "next/image";
import { resolveI18n } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import { formatCount, formatPrice } from "./format";
import { isOptimizableImageHost } from "./image";
import { findEntries, markMatches, type SearchEntry } from "./live-search";
import { MaterialIcon } from "./primitives";
import { readingAlignClass, readingRowClass, readingTextClass, readsRtl } from "./reading";
import { StoreLink } from "./store-context";
import { cn } from "./utils";
import { useSay, useVoice } from "./voice";

/** Enough to choose from above a phone's keyboard. */
const SHOWN = 6;
/** Rows that hold the place while the list is on its way. */
const WAITING_ROWS = 4;

const STRINGS = {
  none: { en: "Nothing by that name", ar: "ماكو منتج بهذا الاسم", ku: "هیچ بەرهەمێک بەم ناوە نییە" },
  noneHint: { en: "Try fewer letters, or see everything we have.", ar: "جرّب حروف أقل، أو شوف كل اللي عدنا.", ku: "بە پیتی کەمتر تاقی بکەرەوە، یان هەموو بەرهەمەکان ببینە." },
  allProducts: { en: "All products", ar: "شوف كل المنتجات", ku: "هەموو بەرهەمەکان" },
  soldOut: { en: "Sold out", ar: "نفد", ku: "نەماوە" },
  searching: { en: "Searching…", ar: "دا ندوّر…", ku: "گەڕان…" },
} as const;

/** What a screen reader says as the list changes. */
function resultCount(count: number, locale: LocaleCode): string {
  return formatCount(
    count,
    locale,
    locale === "en"
      ? { one: "{count} result", other: "{count} results" }
      : locale === "ku"
        ? { other: "{count} ئەنجام" }
        : { one: "نتيجة وحدة", two: "نتيجتين", few: "{count} نتائج", many: "{count} نتيجة", other: "{count} نتيجة" },
  );
}

function allResults(count: number, locale: LocaleCode): string {
  return formatCount(
    count,
    locale,
    locale === "en"
      ? { one: "See the result", other: "See all {count} results" }
      : locale === "ku"
        ? { one: "ئەنجامەکە ببینە", other: "هەر {count} ئەنجامەکە ببینە" }
        : { one: "شوف النتيجة", two: "شوف النتيجتين", few: "شوف كل الـ {count} نتائج", many: "شوف كل الـ {count} نتيجة", other: "شوف كل الـ {count} نتيجة" },
  );
}

/** Dragging the list puts the phone's keyboard away, to reach the rows under it. */
function putKeyboardAway() {
  if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
}

const LIST_ROW = "flex min-h-[4.5rem] items-center gap-3 py-2";
const WIDE_LINK =
  "mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-bk-input border-bk border-bk-ink bg-bk-surface-alt px-5 font-bk-body text-base font-bold text-bk-ink transition-transform duration-bk-fast active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus motion-reduce:transition-none";

export function LiveResults({
  entries,
  query,
  locale,
  onPick,
}: {
  /** Null while the list is on its way. */
  entries: readonly SearchEntry[] | null;
  query: string;
  locale: LocaleCode;
  /** The shopper follows a link here (the menu closes itself). */
  onPick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const voice = useVoice();
  const say = useSay(locale);
  const hits = entries && findEntries(entries, query);
  const state = !hits ? "waiting" : hits.length > 0 ? "found" : "none";
  const spoken = !hits
    ? say(STRINGS.searching)
    : hits.length > 0
      ? resultCount(hits.length, locale)
      : say(STRINGS.none);

  return (
    <div data-live-results={state} onTouchMove={putKeyboardAway}>
      <p role="status" className="sr-only">
        {spoken}
      </p>
      {!hits && <WaitingRows locale={locale} />}
      {hits && hits.length === 0 && (
        <div className={cn("flex flex-col py-4", readingAlignClass(locale))}>
          <p aria-hidden="true" className={cn("font-bk-display text-lg font-black text-bk-ink", readingTextClass(locale))}>
            {say(STRINGS.none)}
          </p>
          <p className={cn("mt-1 font-bk-body text-sm text-bk-ink-soft", readingTextClass(locale))}>
            {say(STRINGS.noneHint)}
          </p>
          <StoreLink href="/products" onClick={onPick} className={WIDE_LINK}>
            {say(STRINGS.allProducts)}
          </StoreLink>
        </div>
      )}
      {hits && hits.length > 0 && (
        <ul>
          {hits.slice(0, SHOWN).map((entry) => (
            <li key={entry.id} className="border-b border-bk-divider last:border-0">
              <ResultRow entry={entry} query={query} locale={locale} onPick={onPick} />
            </li>
          ))}
        </ul>
      )}
      {hits && hits.length > SHOWN && (
        <StoreLink href={`/search?q=${encodeURIComponent(query.trim())}`} onClick={onPick} className={WIDE_LINK}>
          {voice(allResults(hits.length, locale))}
        </StoreLink>
      )}
    </div>
  );
}

function ResultRow({
  entry,
  query,
  locale,
  onPick,
}: {
  entry: SearchEntry;
  query: string;
  locale: LocaleCode;
  onPick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <StoreLink
      href={entry.href}
      onClick={onPick}
      className={cn(
        LIST_ROW,
        "transition-opacity duration-bk-fast active:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus motion-reduce:transition-none",
        readingRowClass(locale),
      )}
    >
      <span className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-bk-input bg-bk-surface-alt text-bk-ink-faint">
        {entry.image ? (
          <Image
            src={entry.image}
            alt=""
            fill
            sizes="56px"
            unoptimized={!isOptimizableImageHost(entry.image)}
            className={cn("object-cover", !entry.buyable && "opacity-50")}
          />
        ) : (
          <MaterialIcon name="image" className="text-2xl" />
        )}
      </span>
      <span className={cn("flex min-w-0 flex-1 flex-col gap-0.5", readingTextClass(locale))}>
        <bdi className="line-clamp-2 font-bk-body text-[15px] font-bold leading-snug text-bk-ink">
          {markMatches(entry.name, query).map((part, i) =>
            part.hit ? (
              <mark key={i} className="bg-bk-primary/35 text-inherit">
                {part.text}
              </mark>
            ) : (
              part.text
            ),
          )}
        </bdi>
        <span className={cn("flex items-baseline gap-2 font-bk-body tabular-nums", readingRowClass(locale))}>
          <bdi className="text-[15px] font-black text-bk-ink">{formatPrice(entry.price, locale)}</bdi>
          {entry.was != null && (
            <bdi className="text-xs text-bk-ink-soft line-through">{formatPrice(entry.was, locale)}</bdi>
          )}
          {!entry.buyable && <span className="text-xs text-bk-ink-soft">{resolveI18n(STRINGS.soldOut, locale)}</span>}
        </span>
      </span>
      <MaterialIcon name={readsRtl(locale) ? "chevron_left" : "chevron_right"} className="shrink-0 text-xl text-bk-ink-soft" />
    </StoreLink>
  );
}

/** The rows' own shape, empty, from the first letter until the list is here. */
function WaitingRows({ locale }: { locale: LocaleCode }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: WAITING_ROWS }, (_, i) => (
        <div key={i} className={cn(LIST_ROW, "border-b border-bk-divider last:border-0", readingRowClass(locale))}>
          <span className="bk-skeleton h-14 w-14 shrink-0 rounded-bk-input bg-bk-surface-alt" />
          <span className={cn("flex min-w-0 flex-1 flex-col gap-2", readingAlignClass(locale))}>
            <span className="bk-skeleton h-4 w-3/5 rounded-bk-input bg-bk-surface-alt" />
            <span className="bk-skeleton h-4 w-1/4 rounded-bk-input bg-bk-surface-alt" />
          </span>
        </div>
      ))}
    </div>
  );
}
