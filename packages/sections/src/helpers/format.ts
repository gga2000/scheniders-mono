/** Locale-aware IQD suffix (EC35). Arabic + Kurdish (Iraqi Kurdish is written
 *  in Arabic script) use the Arabic glyph د.ع; an English UI reads better with
 *  the Latin "IQD" than Arabic currency mixed into English text. */
function iqdSuffix(locale?: "ar" | "en" | "ku"): string {
  return locale === "en" ? "IQD" : "د.ع";
}

/**
 * Schneiders price format: "85,000 د.ع" (ar/ku) or "85,000 IQD" (en).
 * - Latin digits with thousands separator (per design files)
 * - Locale-aware currency suffix; omitting `locale` keeps the Arabic glyph
 *   (back-compatible — the dominant storefront locale).
 */
export function formatPrice(
  amount: number,
  locale?: "ar" | "en" | "ku",
): string {
  const n = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(amount)));
  return `${n} ${iqdSuffix(locale)}`;
}

/** `formatPrice` split into its number and currency, for layouts that set
 *  the currency smaller than the amount. Same digits, same suffix. */
export function formatPriceParts(
  amount: number,
  locale?: "ar" | "en" | "ku",
): { amount: string; currency: string } {
  const n = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(amount)));
  return { amount: n, currency: iqdSuffix(locale) };
}

/**
 * Locale-aware percent, mirroring `formatPrice`: the number carries its
 * sign as one unit ("36٪" / "36% off" in English), Latin digits either
 * way. Keeping the sign glued to the number is what lets a caller wrap
 * the pair in a single `<bdi>` — split them and the bidi algorithm drags
 * the sign to the far side of the phrase on this LTR page.
 */
export function formatPercent(
  value: number,
  locale?: "ar" | "en" | "ku",
): string {
  const n = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(Math.round(value));
  return locale === "en" ? `${n}%` : `${n}٪`;
}

/**
 * Whole-percent discount, or null when there is no REAL discount to show.
 *
 * One place decides what "on sale" means, so a badge can never claim a
 * saving the cart will not honour. `price` here is the shopper-facing
 * price (queries.ts already resolves `website_price ?? price`), and a
 * zero/negative price is treated as no discount rather than 100% off.
 */
export function discountPercent(
  price: number,
  compareAt?: number | null,
): number | null {
  if (compareAt == null) return null;
  if (!(price > 0)) return null;
  if (!(compareAt > price)) return null;
  return Math.round(((compareAt - price) / compareAt) * 100);
}

export function formatSavings(
  original: number,
  current: number,
  locale?: "ar" | "en" | "ku",
): string | null {
  if (!original || original <= current) return null;
  return formatPrice(original - current, locale);
}

type CountLocale = "ar" | "en" | "ku";

/**
 * Plural forms keyed by CLDR category. `other` is mandatory (every locale has
 * it); the rest are optional so English callers pass `{ one, other }` while
 * Arabic callers can spell out `zero/one/two/few/many` ("قطعة وحدة",
 * "قطعتين", "3 قطع", "11 قطعة"). `{count}` inside a form is replaced with the Latin-digit
 * count — the storefront never prints Arabic-Indic digits (prices don't).
 */
export type CountForms = Partial<Record<Intl.LDMLPluralRule, string>> & {
  other: string;
};

/**
 * Locale-aware count string via `Intl.PluralRules`, replacing the ad-hoc
 * `${n} item${n === 1 ? "" : "s"}` / `${n} عنصر` pairs (Arabic has six plural
 * categories, so a single form is wrong for 2 and for 3–10). Kurdish (Sorani)
 * counts without a plural: its forms are one `other`, whatever the number.
 */
export function formatCount(
  count: number,
  locale: CountLocale,
  forms: CountForms,
): string {
  const rules = new Intl.PluralRules(locale === "en" ? "en" : "ar");
  const category = rules.select(count);
  const form = forms[category] ?? forms.other;
  return form.replace("{count}", String(count));
}

const PRODUCTS: Record<CountLocale, CountForms> = {
  ar: { one: "منتج واحد", two: "منتجين", few: "{count} منتجات", many: "{count} منتج", other: "{count} منتج" },
  en: { one: "1 product", other: "{count} products" },
  ku: { other: "{count} بەرهەم" },
};

/** A count of products: «منتج واحد», «منتجين», «3 منتجات», «11 منتج». The
 *  catalogue, a category's head and the menu count this way. */
export function formatProducts(count: number, locale: CountLocale): string {
  return formatCount(count, locale, PRODUCTS[locale]);
}

/**
 * A count of pieces in the shopper's words: «قطعة وحدة», «قطعتين», «3 قطع»,
 * «11 قطعة» ("1 item", "2 items" in English; Kurdish counts without a
 * plural), never «عنصر». The cart, the sticky bar's total and the order
 * tracker count this way.
 */
export function formatPieces(count: number, locale: CountLocale): string {
  if (locale === "ku") return `${count} پارچە`;
  return locale === "en"
    ? formatCount(count, locale, { one: "{count} item", other: "{count} items" })
    : formatCount(count, locale, {
        one: "قطعة وحدة",
        two: "قطعتين",
        few: "{count} قطع",
        many: "{count} قطعة",
        other: "{count} قطعة",
      });
}

/**
 * The one rating number every surface prints and draws: one decimal, the
 * same rounding `computeRatingSummary` applies to its average. The identity
 * chip, the scent card and the reviews summary pass this to
 * `<Stars precision="exact">`, so «4.7» and a 70% fifth star always come
 * from the same value.
 */
export function displayRating(avg: number): number {
  return Math.round(avg * 10) / 10;
}
