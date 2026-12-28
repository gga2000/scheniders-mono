import { z } from "zod";
import { nameWidth } from "../../../helpers/name-width";
import { cn } from "../../../helpers/utils";
import { QUIET_ON_INK, type Spec } from "../kit";

type Reading = Pick<Spec, "label" | "value">;

/** As many numbers as stand beside each other in the opening. */
export const READOUT_HOLDS = 3;
/** Four short ones still keep to one line each on a phone: how wide their
 *  values may be together, as `nameWidth` counts. */
const FOUR_FIT = 16.8;

/** The details the shop wants read first, by key and in its order. */
export const firstDetails = z.array(z.string()).max(READOUT_HOLDS).optional().catch(undefined);

/** A product's details with the shop's first ones in front. One the product
 *  does not have leaves its place to the next. */
export function inShopOrder<T extends Pick<Spec, "key">>(specs: readonly T[], first: readonly string[] = []): T[] {
  const place = (s: T) => (first.includes(s.key) ? first.indexOf(s.key) : first.length);
  return [...specs].sort((a, b) => place(a) - place(b));
}

/** What the readout says of a product: all it has where those are four short
 *  numbers, otherwise its first three. */
export function forReadout<T extends Reading>(specs: readonly T[]): T[] {
  const four = specs.length === READOUT_HOLDS + 1 && specs.reduce((sum, s) => sum + nameWidth(s.value), 0) <= FOUR_FIT;
  return specs.slice(0, four ? READOUT_HOLDS + 1 : READOUT_HOLDS);
}

/** The look's dark readout: a device's numbers in one row, a hairline between
 *  them. It lies on a tile of the ink colour, over a name or a price that
 *  starts on the same line. */
export function Readout({ specs, className }: { specs: readonly Reading[]; className?: string }) {
  const four = specs.length > READOUT_HOLDS;
  // As wide as its words, so that the numbers keep to one line each. Two halve the row.
  const room = specs.length === 2 ? "basis-1/2" : "flex-auto";
  return (
    <dl className={cn("flex [container-type:inline-size] [&>div+div]:border-s [&>div+div]:border-bk-surface/15 [&>div:first-child]:ps-5 lg:[&>div:first-child]:ps-7", className)}>
      {specs.map((x) => (
        <div key={x.label} className={cn("min-w-0 pb-2.5 pt-3.5 lg:py-5", room, four ? "px-[clamp(10px,2.9cqi,24px)]" : "px-[clamp(16px,4.2cqi,24px)]")}>
          <dt className={cn("truncate font-bk-body text-[12px] leading-[1.6]", QUIET_ON_INK)}>{x.label}</dt>
          {/* The clamp cuts at the line box: it leaves room for the tail of «ج». */}
          <dd className={cn("line-clamp-2 pb-[.115em] font-bk-display font-bold", four ? "text-[length:clamp(13px,3.6cqi,20px)] leading-[1.57]" : "text-[length:clamp(15px,4cqi,20px)] leading-[1.57]")}>
            <bdi>{x.value}</bdi>
          </dd>
        </div>
      ))}
    </dl>
  );
}
