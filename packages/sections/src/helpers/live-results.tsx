"use client";

// What a search box shows under itself while the shopper types: the
// products that match, with photo and price, and the way to all of them.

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

/** Enough to choose from above a phone's keyboard. */
const SHOWN = 6;

const STRINGS = {
  none: { en: "Nothing by that name", ar: "ماكو منتج بهذا الاسم", ku: "هیچ بەرهەمێک بەم ناوە نییە" },
  noneHint: { en: "Try fewer letters, or see everything we have.", ar: "جرّب حروف أقل، أو شوف كل اللي عدنا.", ku: "پیتی کەمتر تاقی بکەوە، یان هەموو بەرهەمەکان ببینە." },
  allProducts: { en: "All products", ar: "شوف كل المنتجات", ku: "هەموو بەرهەمەکان" },
  soldOut: { en: "Sold out", ar: "نفد", ku: "تەواو بووە" },
} as const;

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

export function LiveResults({
  entries,
  query,
  locale,
  onPick,
}: {
  entries: readonly SearchEntry[];
  query: string;
  locale: LocaleCode;
  /** The shopper opened a result (the menu closes itself). */
  onPick?: () => void;
}) {
  const rtl = readsRtl(locale);
  const hits = findEntries(entries, query);
  const ctaCls =
    "mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-bk-input border-bk border-bk-ink bg-bk-surface-alt px-5 font-bk-body text-base font-bold text-bk-ink transition-transform duration-bk-fast active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus motion-reduce:transition-none";

  if (hits.length === 0) {
    return (
      <div data-live-results="none" className={cn("flex flex-col py-4", readingAlignClass(locale))}>
        <p role="status" className={cn("font-bk-display text-lg font-black text-bk-ink", readingTextClass(locale))}>
          {resolveI18n(STRINGS.none, locale)}
        </p>
        <p className={cn("mt-1 font-bk-body text-sm text-bk-ink-soft", readingTextClass(locale))}>
          {resolveI18n(STRINGS.noneHint, locale)}
        </p>
        <StoreLink href="/products" onClick={onPick} className={ctaCls}>
          {resolveI18n(STRINGS.allProducts, locale)}
        </StoreLink>
      </div>
    );
  }

  return (
    <div data-live-results="">
      <p role="status" className="sr-only">
        {allResults(hits.length, locale)}
      </p>
      <ul>
        {hits.slice(0, SHOWN).map((e) => (
          <li key={e.id} className="border-b border-bk-divider last:border-0">
            <StoreLink
              href={e.href}
              onClick={onPick}
              className={cn(
                "flex min-h-[4.5rem] items-center gap-3 py-2 transition-opacity duration-bk-fast active:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus motion-reduce:transition-none",
                readingRowClass(locale),
              )}
            >
              <span className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-bk-input bg-bk-surface-alt text-bk-ink-faint">
                {e.image ? (
                  <Image
                    src={e.image}
                    alt=""
                    fill
                    sizes="56px"
                    unoptimized={!isOptimizableImageHost(e.image)}
                    className={cn("object-cover", !e.buyable && "opacity-50")}
                  />
                ) : (
                  <MaterialIcon name="image" className="text-2xl" />
                )}
              </span>
              <span className={cn("flex min-w-0 flex-1 flex-col gap-0.5", readingTextClass(locale))}>
                <bdi className="line-clamp-2 font-bk-body text-[15px] font-bold leading-snug text-bk-ink">
                  {markMatches(e.name, query).map((part, i) =>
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
                  <bdi className="text-[15px] font-black text-bk-ink">{formatPrice(e.price, locale)}</bdi>
                  {e.was != null && (
                    <bdi className="text-xs text-bk-ink-soft line-through">{formatPrice(e.was, locale)}</bdi>
                  )}
                  {!e.buyable && <span className="text-xs text-bk-ink-soft">{resolveI18n(STRINGS.soldOut, locale)}</span>}
                </span>
              </span>
              <MaterialIcon name={rtl ? "chevron_left" : "chevron_right"} className="shrink-0 text-xl text-bk-ink-soft" />
            </StoreLink>
          </li>
        ))}
      </ul>
      {hits.length > SHOWN && (
        <StoreLink href={`/search?q=${encodeURIComponent(query.trim())}`} onClick={onPick} className={ctaCls}>
          {allResults(hits.length, locale)}
        </StoreLink>
      )}
    </div>
  );
}
