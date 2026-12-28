// Express identity label: the perfume name as the h1, then quiet tags —
// the maker («الشركة: …», the strongest tag), who it is for, bottle size —
// and the real rating. Every fact is merchant-entered product data; absent
// data simply isn't shown.

import { cn } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import { displayRating, formatCount } from "../helpers/format";
import { MaterialIcon, Stars } from "../helpers/primitives";
import type { Product } from "../types";
import { readsRtl, xs } from "./text";
import { shownName } from "../helpers/product-name";

/** The h1: the merchant's public display name when set, else the full
 *  product name with the stored brand removed — only an exact match, as a
 *  leading word or a medial "من {brand}". Never guesses a brand. */
export function displayNameOf(product: Product): string {
  const explicit = product.display_name?.trim();
  if (explicit) return shownName(explicit);
  const name = product.name.trim();
  const brand = product.brand?.trim();
  if (!brand) return shownName(name);
  const stripped = name
    .replace(` من ${brand}`, "")
    .replace(new RegExp(`^${brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+`), "")
    .trim();
  return shownName(stripped || name);
}

/** «تقييم واحد» / «تقييمين» / «6 تقييمات» / «11 تقييم» — the review count
 *  with the right Arabic plural form. */
export function reviewCountLabel(count: number, locale: LocaleCode): string {
  return formatCount(count, locale, {
    one: xs("reviewCountOne", locale),
    two: xs("reviewCountTwo", locale),
    few: xs("reviewCountFew", locale),
    many: xs("reviewCountMany", locale),
    other: xs("reviewCountMany", locale),
  });
}

/** The identity row's rating as a link to the reviews summary
 *  (`#reviews-summary`, never `#reviews`, which opens the review form).
 *  One number for the text and the stars: `displayRating(avg)`. The
 *  before: layer stretches the 28px tag to a 44px hit area. */
function RatingLink({
  reviewCount,
  avgRating,
  locale,
  rtl,
}: {
  reviewCount: number;
  avgRating: number;
  locale: LocaleCode;
  rtl: boolean;
}) {
  const shown = displayRating(avgRating);
  const label = shown.toFixed(1);
  return (
    <a
      href="#reviews-summary"
      data-rating-link="summary"
      className={cn(
        "relative inline-flex h-7 items-center gap-1 rounded-bk-pill border-bk border-bk-divider px-2.5 font-bk-body text-xs font-bold text-bk-ink",
        "before:absolute before:inset-x-0 before:-inset-y-2 before:content-['']",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus",
        rtl && "flex-row-reverse",
      )}
    >
      <Stars value={shown} precision="exact" size={12} label={`${label} / 5`} />
      <bdi className="tabular-nums">{label}</bdi>
      <span className="font-normal text-bk-ink-soft">({reviewCountLabel(reviewCount, locale)})</span>
    </a>
  );
}

export const GENDER_ICON = { men: "man", women: "woman", unisex: "wc" } as const;

export function Tag({
  children,
  strong,
  className,
  "data-tag": dataTag,
}: {
  children: React.ReactNode;
  strong?: boolean;
  className?: string;
  "data-tag"?: string;
}) {
  return (
    <span
      data-tag={dataTag}
      className={cn(
        "inline-flex h-7 items-center gap-1 rounded-bk-pill px-2.5 font-bk-body text-xs font-bold",
        strong
          ? "bg-bk-secondary text-bk-on-secondary"
          : "border-bk border-bk-divider text-bk-ink-soft",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function IdentityLabel({
  product,
  locale,
  reviewCount,
  avgRating,
  showRating,
  ratingLink = false,
  tagline,
}: {
  product: Product;
  locale: LocaleCode;
  reviewCount: number;
  avgRating: number;
  showRating: boolean;
  /** Render the rating as the summary link (identity_rating
   *  "summary_link") instead of the plain tag. */
  ratingLink?: boolean;
  /** tagline_i18n, resolved: one promise line under the name. Empty = none. */
  tagline?: string;
}) {
  const rtl = readsRtl(locale);
  const brand = product.brand?.trim();
  const size = product.size_ml;
  const gender = product.gender;
  const rating = showRating && reviewCount > 0;
  const align = rtl ? "items-end text-right" : "items-start text-left";

  return (
    <div className={cn("flex flex-col gap-2", align)}>
      <h1 className="font-bk-display text-[30px] font-black leading-[1.1] text-bk-ink text-balance">
        {displayNameOf(product)}
      </h1>
      {tagline ? (
        <p
          className="font-bk-body text-[15px] font-bold leading-snug text-bk-ink-soft text-balance"
          data-i18n-field="tagline_i18n"
        >
          {tagline}
        </p>
      ) : null}
      {(brand || gender || size || rating) && (
        // w-full pins the row to the column (a column flex item otherwise
        // sizes to its nowrap content); min-w-0 on the brand pill then lets
        // a long brand ellipsize inside the gutter instead of off-screen.
        <div className={cn("flex w-full flex-wrap items-center gap-1.5", rtl && "flex-row-reverse")}>
          {brand && (
            <Tag strong className="min-w-0 max-w-full" data-tag="brand">
              {/* <bdi> isolates the phrase and takes its direction from the
                  label, so «الشركة:» leads on the right even when the brand
                  itself is Latin. */}
              <bdi className="min-w-0 truncate">
                <span className="font-medium">{xs("brandLabel", locale)}</span>{" "}
                <span translate="no" className="tracking-wide">
                  {brand}
                </span>
              </bdi>
            </Tag>
          )}
          {gender && (
            <Tag className={cn(rtl && "flex-row-reverse")}>
              <MaterialIcon name={GENDER_ICON[gender]} className="text-sm" />
              {xs(gender, locale)}
            </Tag>
          )}
          {size ? (
            <Tag className="tabular-nums">
              <bdi>{xs("sizeMl", locale, { n: size })}</bdi>
            </Tag>
          ) : null}
          {rating && ratingLink && (
            <RatingLink reviewCount={reviewCount} avgRating={avgRating} locale={locale} rtl={rtl} />
          )}
          {rating && !ratingLink && (
            <Tag className={cn("text-bk-ink", rtl && "flex-row-reverse")}>
              <Stars value={avgRating} size={12} label={`${avgRating.toFixed(1)} / 5`} />
              <bdi className="tabular-nums">{avgRating.toFixed(1)}</bdi>
              <span className="font-normal text-bk-ink-soft">
                ({xs("reviews", locale, { count: reviewCount })})
              </span>
            </Tag>
          )}
        </div>
      )}
    </div>
  );
}
