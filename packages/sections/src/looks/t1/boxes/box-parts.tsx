// =====================================================================
// Box parts — what every shoe box in the look is made of
// =====================================================================
// The colour rhythm of the boxes and the lines printed on an end label.
// Server-safe: the opening stack, the cards and the lids all read it.
// =====================================================================

import type { LocaleCode } from "@scheniders/shared";
import type { Product } from "../../../types";
import { editorialUnitsLeft } from "../../../helpers/editorial-card";
import { formatPriceParts } from "../../../helpers/format";
import { cardName } from "../../../helpers/product-name";
import { cn } from "../../../helpers/utils";
import { productAxes, type ColourChoice, type SizeChoice } from "../../../helpers/variant-axes";

export type BoxTone = "dark" | "blue";

/** The boxes of the tower: blue and dark by turns. */
export const boxTone = (i: number): BoxTone => (i % 2 === 0 ? "blue" : "dark");

/** Two dark, two blue, one of each: a rhythm that never falls into a
 *  chessboard on two, three or four columns. */
const GRID_RHYTHM: readonly BoxTone[] = ["blue", "dark", "dark", "blue", "blue", "dark"];
export const gridTone = (i: number): BoxTone => GRID_RHYTHM[i % GRID_RHYTHM.length];

export interface LabelFacts {
  id: string;
  href: string;
  name: string;
  amount: string;
  currency: string;
  colours: ColourChoice[];
  sizes: SizeChoice[];
  left: number;
  soldOut: boolean;
}

export function labelFacts(product: Product, locale: LocaleCode): LabelFacts {
  const { colour, size } = productAxes(product);
  const left = editorialUnitsLeft(product);
  return {
    id: product.id,
    href: `/products/${encodeURIComponent(product.slug ?? product.id)}`,
    name: cardName(product),
    ...formatPriceParts(product.price, locale),
    colours: colour?.values ?? [],
    sizes: size?.values ?? [],
    left,
    soldOut: left <= 0,
  };
}

/** The sizes printed in a row, a sold one struck through (never hidden). */
export function SizeRow({ sizes, className }: { sizes: SizeChoice[]; className?: string }) {
  return (
    <span data-box-sizes className={cn("flex flex-wrap font-bk-display tabular-nums", className)}>
      {sizes.map((s) =>
        s.available ? (
          <bdi key={s.label}>{s.label}</bdi>
        ) : (
          <s key={s.label} data-size-out className="font-normal text-bk-ink-soft decoration-bk-danger decoration-[1.5px]">
            <bdi>{s.label}</bdi>
          </s>
        ),
      )}
    </span>
  );
}

/** Colours as small square chips, the way a label is stamped. */
export function ColourChips({ colours, className }: { colours: ColourChoice[]; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("flex items-center gap-1", className)}>
      {colours.slice(0, 5).map((c) => (
        <span
          key={c.label}
          className={cn("h-3 w-3 rounded-[1px]", !c.available && "opacity-35")}
          style={{ backgroundColor: c.hex, boxShadow: "0 0 0 1px rgb(255 255 255 / 0.5)" }}
        />
      ))}
    </span>
  );
}

export function Price({ facts, className }: { facts: LabelFacts; className?: string }) {
  return (
    <bdi className={cn("whitespace-nowrap font-bk-display font-bold tabular-nums", className)}>
      {facts.amount}
      <small className="ms-1 text-[0.6em] font-medium">{facts.currency}</small>
    </bdi>
  );
}
