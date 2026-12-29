import type { LocaleCode } from "@scheniders/shared";
import { RollingPrice } from "../helpers/rolling-price";
import { cn } from "../helpers/utils";

/** The new words come as the lid goes (gift-box.tsx). */
const CSS = `
@media (prefers-reduced-motion: no-preference) {
  .bk-gift-said { animation: bk-fade-up calc(var(--bk-duration-base, 250ms) * 1.6) ease-out calc(var(--bk-duration-base, 250ms) * 1.4) backwards; }
}
[data-bk-motion="reduce"] .bk-gift-said { animation: none; }
`;

/** The merchant's sentence, with the gift's name in it and the amount still
 *  missing as a price that rolls down while the cart grows. */
export function GiftWords({
  text,
  remaining,
  gift,
  says,
  locale,
}: {
  text: string;
  remaining: number;
  gift: string;
  /** The words are news: the box is opening right now. */
  says: boolean;
  locale: LocaleCode;
}) {
  return (
    <p className={cn("font-bk-display text-base font-bold leading-snug", says && "bk-gift-said")}>
      <style href="bk-gift-words" precedence="bk-sections">
        {CSS}
      </style>
      {text.split(/(\{remaining\}|\{gift\})/).map((part, i) => {
        if (part === "{remaining}") return <RollingPrice key={i} value={remaining} locale={locale} />;
        return part === "{gift}" ? <bdi key={i}>{gift}</bdi> : part;
      })}
    </p>
  );
}
