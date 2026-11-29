"use client";

// =====================================================================
// KidsPanel — what the shopper picks before adding a kids' product
// =====================================================================
// One panel for the age grid's sheet and the product page: who it suits
// («يناسب من سنتين إلى 8 سنين»), a chip row per option the product is
// really sold in, the size the store's own chart gives for the chosen age
// marked «يناسبه» and pre-picked (the shopper can change it; the order
// keeps what they picked), the gift wrap switch when the store wraps, and
// the add button with the line's price.
// =====================================================================

import { useMemo, useState } from "react";
import { ageWord, pixelContentsFromItems, suggestSize, type LocaleCode, type SizeChart } from "@scheniders/shared";
import { useCart, withGiftWrap } from "./cart-store";
import { formatPriceParts } from "./format";
import { GiftWrapToggle } from "./gift-wrap-toggle.client";
import { chosenVariant, valueAvailable, type KidsItem } from "./kids-items";
import { kidsString } from "./kids-strings";
import { trackPixel } from "./pixels";
import { readsRtl } from "./reading";
import { cn, PRESSABLE } from "./utils";

export function KidsPrice({ amount, locale, className }: { amount: number; locale: LocaleCode; className?: string }) {
  const p = formatPriceParts(amount, locale);
  return (
    <b dir="ltr" className={cn("whitespace-nowrap font-bold tabular-nums [unicode-bidi:isolate]", className)}>
      {p.amount}
      <small className="ms-1 text-[0.72em] font-medium">{p.currency}</small>
    </b>
  );
}

/** «2–8 سنين»: the numbers kept left to right so they never flip. */
export function AgeBadgeText({ item, locale }: { item: KidsItem; locale: LocaleCode }) {
  const r = item.range;
  if (!r) return null;
  const unit = locale === "en" ? "years" : locale === "ku" ? "ساڵ" : r.max <= 10 ? "سنين" : "سنة";
  const nums = r.min === r.max ? `${r.min}` : `${r.min}–${r.max}`;
  return (
    <span data-i18n-field>
      <bdi dir="ltr" className="tabular-nums">
        {nums}
      </bdi>{" "}
      {unit}
    </span>
  );
}

export function suitsLine(item: KidsItem, locale: LocaleCode): string {
  const r = item.range;
  if (!r) return "";
  if (r.min === r.max) return kidsString("suits_one", locale, { age: ageWord(r.min, locale) });
  return kidsString("suits", locale, { from: ageWord(r.min, locale), to: ageWord(r.max, locale) });
}

export function KidsPanel({
  item,
  age,
  charts,
  wrapPrice,
  locale,
  onAdded,
  showAges = true,
}: {
  item: KidsItem;
  age: number | null;
  charts: SizeChart[];
  /** The store's wrap price per piece, or null when it does not wrap. */
  wrapPrice: number | null;
  locale: LocaleCode;
  onAdded?: () => void;
  /** The «يناسب …» line; the product page can turn it off. */
  showAges?: boolean;
}) {
  const rtl = readsRtl(locale);
  const addItem = useCart((s) => s.addItem);
  const sizeOption = item.options.find((o) => o.isSize) ?? null;
  const suggestion = useMemo(
    () => (sizeOption ? suggestSize(age, charts, sizeOption.values) : null),
    [age, charts, sizeOption],
  );

  const initialChoice = (): Record<string, string> => {
    const c: Record<string, string> = {};
    for (const o of item.options) {
      const only = o.values.length === 1 ? o.values[0] : undefined;
      if (only) c[o.name] = only;
    }
    if (sizeOption && suggestion && valueAvailable(item, c, sizeOption.name, suggestion.size)) {
      c[sizeOption.name] = suggestion.size;
    }
    return c;
  };
  const [choice, setChoice] = useState<Record<string, string>>(initialChoice);
  const [wrap, setWrap] = useState(false);
  const [added, setAdded] = useState(false);

  // Another product or a new suggested size (the age moved) starts the
  // choice again; the shopper's own picks stand until then.
  const seed = `${item.id}|${suggestion?.size ?? ""}`;
  const [seenSeed, setSeenSeed] = useState(seed);
  if (seenSeed !== seed) {
    setSeenSeed(seed);
    setChoice(initialChoice());
    setAdded(false);
  }

  const variant = item.options.length > 0 ? chosenVariant(item, choice) : null;
  const goodsPrice = variant ? variant.price : item.price;
  const wrapOn = wrap && wrapPrice !== null;
  const linePrice = goodsPrice + (wrapOn ? (wrapPrice ?? 0) : 0);
  const missing = item.options.find((o) => !choice[o.name]);
  const canAdd = !item.soldOut && (item.options.length === 0 ? item.maxQty > 0 : !!variant?.available);

  const add = () => {
    if (!canAdd) return;
    const base = {
      product_id: item.id,
      variant_id: variant?.id ?? null,
      name: item.name,
      variant_name: variant?.name ?? null,
      price: goodsPrice,
      quantity: 1,
      image_url: item.image,
      base_price: goodsPrice,
      ...(item.priceTiers ? { price_tiers: item.priceTiers } : {}),
    };
    addItem(wrapOn ? withGiftWrap(base, wrapPrice) : base);
    trackPixel("AddToCart", pixelContentsFromItems([{ product_id: item.id, price: linePrice, quantity: 1 }]));
    setAdded(true);
    onAdded?.();
  };

  return (
    <div data-kids-panel={item.id}>
      {showAges && item.range && <p className="font-bk-body text-sm leading-relaxed text-bk-ink-soft">{suitsLine(item, locale)}</p>}

      {item.options.map((o) => {
        const suggestedHere = o.isSize && suggestion ? suggestion.size : null;
        return (
          <div key={o.name} role="group" aria-label={kidsString("pick_option", locale, { name: o.name })}>
            <p className={cn("mx-1 mb-2 mt-3 flex items-baseline justify-between gap-3 font-bk-body text-[13px] font-semibold text-bk-ink", rtl && "flex-row-reverse")}>
              <span data-i18n-field>{o.name}</span>
              {suggestedHere && age !== null && (
                <small data-kids-suggested className="font-medium text-bk-ink-soft">
                  {kidsString("suggested_for", locale, { age: ageWord(age, locale) })}
                </small>
              )}
            </p>
            <div className={cn("flex flex-wrap gap-1.5 pt-2", rtl && "flex-row-reverse")}>
              {o.values.map((v) => {
                const on = choice[o.name] === v;
                const ok = valueAvailable(item, choice, o.name, v);
                return (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={on}
                    disabled={!ok}
                    data-kids-size={o.isSize ? v : undefined}
                    onClick={() => setChoice((c) => ({ ...c, [o.name]: v }))}
                    className={cn(
                      "relative h-12 min-w-[52px] rounded-2xl px-3 font-bk-body text-[15px] font-semibold transition-colors disabled:cursor-not-allowed disabled:line-through disabled:opacity-40",
                      on ? "bg-bk-ink text-bk-surface" : "bg-bk-surface-alt text-bk-ink",
                    )}
                  >
                    <bdi dir="auto">{v}</bdi>
                    {suggestedHere === v && (
                      <i
                        className="absolute -top-[9px] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[9px] px-1.5 font-bk-body text-[10px] font-semibold not-italic leading-[18px]"
                        style={{ backgroundColor: "var(--bk-primary, #ff7a3d)", color: "var(--bk-on-primary, #23201f)" }}
                      >
                        {kidsString("fits", locale)}
                      </i>
                    )}
                  </button>
                );
              })}
            </div>
            {suggestedHere && <p className="mx-1 mt-2 font-bk-body text-xs leading-relaxed text-bk-ink-soft">{kidsString("size_hint", locale)}</p>}
          </div>
        );
      })}

      {wrapPrice !== null && (
        <GiftWrapToggle on={wrap} onToggle={() => setWrap((w) => !w)} wrapPrice={wrapPrice} locale={locale} testId="kids" className="mt-3" />
      )}

      <button
        type="button"
        data-kids-add={item.id}
        disabled={!canAdd}
        onClick={add}
        aria-label={kidsString("add_name", locale, { name: item.name })}
        className={cn(
          "mt-3.5 flex h-[58px] w-full items-center justify-between rounded-full px-6 font-bk-display text-lg font-bold disabled:cursor-not-allowed disabled:opacity-50",
          rtl && "flex-row-reverse",
          PRESSABLE,
        )}
        style={{ backgroundColor: "var(--bk-primary, #ff7a3d)", color: "var(--bk-on-primary, #23201f)" }}
      >
        <span>
          {item.soldOut
            ? kidsString("sold_out", locale)
            : missing
              ? kidsString("pick_option", locale, { name: missing.name })
              : added
                ? kidsString("added", locale)
                : kidsString("add", locale)}
        </span>
        <KidsPrice amount={linePrice} locale={locale} />
      </button>
    </div>
  );
}
