"use client";

// Express offer cards (`offer_cards`): the product's real price breaks as
// big radio cards above the form — pieces, price each, total, and the
// saving against buying that many at the base price. The ladder is the
// same `buildPriceLadder` the classic quantity tiles read, and the server
// re-derives every unit price with `resolveTierPrice`, so a card can never
// promise a price the checkout will not charge. Tapping a card sets the
// one quantity the form, the total and the sticky bar all read.
//
// No ladder (no tiers, or none that saves anything) = nothing is drawn and
// the order line's stepper stays the only quantity control.

import { buildPriceLadder, cn, type LocaleCode } from "@scheniders/shared";
import { formatPieces, formatPrice } from "../helpers/format";
import { MaterialIcon } from "../helpers/primitives";
import type { Product } from "../types";
import { readsRtl, xs } from "./text";

/** «قطعة وحدة», «قطعتين», «3 قطع», «11 قطعة»: Arabic counts its nouns by the
 *  number; English and Kurdish keep the words this page uses for them. */
function piecesOf(count: number, locale: LocaleCode): string {
  if (locale === "ar") return formatPieces(count, locale);
  return count === 1 ? xs("offerOne", locale) : xs("offerMany", locale, { count });
}

export function OfferCards({
  product,
  basePrice,
  maxQty,
  qty,
  setQty,
  locale,
}: {
  product: Product;
  basePrice: number;
  maxQty: number;
  qty: number;
  setQty: (update: (q: number) => number) => void;
  locale: LocaleCode;
}) {
  const ladder = buildPriceLadder(product.price_tiers, basePrice, maxQty);
  if (ladder.length === 0) return null;
  const title = xs("offerTitle", locale);
  // The document is LTR in every locale: an Arabic card mirrors by class,
  // with the check on the right and the total on the left.
  const rtl = readsRtl(locale);

  return (
    <fieldset data-layer="offer-cards" className="space-y-bk-xs">
      {/* A legend is not prose to the global bidi rule: plaintext here keeps
          the question mark at the end of an Arabic question. */}
      <legend
        className={cn(
          "mb-bk-xs w-full font-bk-display text-2xl font-black leading-tight text-bk-ink [unicode-bidi:plaintext]",
          rtl ? "text-right" : "text-left",
        )}
      >
        {title}
      </legend>
      <div className="grid gap-bk-xs">
        {ladder.map((rung) => {
          const on = qty === rung.quantity;
          return (
            <label
              key={rung.quantity}
              className={cn(
                "relative flex min-h-16 cursor-pointer items-center gap-bk-sm rounded-bk-card border-bk-bold px-bk-md py-bk-sm",
                rtl && "flex-row-reverse",
                "transition-[background-color,border-color,transform] duration-bk-fast active:scale-[0.99] motion-reduce:transition-none",
                on ? "border-bk-ink bg-bk-primary text-bk-on-primary" : "border-bk-divider bg-bk-surface text-bk-ink",
              )}
            >
              <input
                type="radio"
                name={`offer-${product.id}`}
                value={rung.quantity}
                checked={on}
                onChange={() => setQty(() => rung.quantity)}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-bk-bold peer-focus-visible:ring-2 peer-focus-visible:ring-bk-focus",
                  on ? "border-bk-ink bg-bk-ink text-bk-surface" : "border-bk-divider",
                )}
              >
                {on && <MaterialIcon name="check" className="text-base" />}
              </span>
              <span className={cn("min-w-0 flex-1", rtl ? "text-right" : "text-left")}>
                {/* A line that opens with a number: the global bidi rule is for
                    paragraphs, so here the number would end up after its word. */}
                <span className="block font-bk-display text-lg font-black leading-tight [unicode-bidi:plaintext]">
                  {piecesOf(rung.quantity, locale)}
                </span>
                {rung.quantity > 1 && (
                  <span className={cn("block font-bk-body text-xs", !on && "opacity-75")}>
                    {xs("offerEach", locale, { price: formatPrice(rung.unit_price, locale) })}
                  </span>
                )}
              </span>
              <span className={cn("flex shrink-0 flex-col", rtl ? "items-start text-left" : "items-end text-right")}>
                <bdi className="font-bk-display text-lg font-black tabular-nums">{formatPrice(rung.total, locale)}</bdi>
                {rung.saves > 0 && (
                  <span
                    className="mt-0.5 rounded-bk-pill px-2 py-0.5 font-bk-body text-[11px] font-bold"
                    style={{ backgroundColor: "var(--bk-success, #1f7a4a)", color: "var(--bk-surface, #ffffff)" }}
                  >
                    {xs("offerSaves", locale, { amount: formatPrice(rung.saves, locale) })}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
