import type { CSSProperties, ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPriceParts } from "../helpers/format";
import { priceDigits } from "./arrangement";

interface Props {
  icon: ReactNode;
  words: string;
  /** What the order comes to. */
  sum: number;
  locale: LocaleCode;
}

/** What the order bar says, on one line in every look, language and sum. */
export function OrderWords({ icon, words, sum, locale }: Props) {
  const total = formatPriceParts(sum, locale);
  // English letters are a little wider than Arabic ones in every face.
  const letters = words.length * (locale === "en" ? 1.08 : 1);
  return (
    <span className="pl-words" style={{ "--l": letters, "--n": priceDigits({ price: sum, from: false }) } as CSSProperties}>
      {icon}
      {words}
      <span className="pl-num pl-total">{total.amount}<small>{total.currency}</small></span>
    </span>
  );
}
