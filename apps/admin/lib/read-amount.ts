import { toLatinDigits } from "@scheniders/shared/phone";
import { formatCount } from "@/lib/format";

/** A cell or a box read as a number: absent (empty), the number, or not a number. */
export type CellNumber = { kind: "empty" } | { kind: "number"; value: number } | { kind: "bad" };

/**
 * An amount in Iraqi dinars, as people write it: "35,000", "35.000",
 * "٣٥٬٠٠٠", "35000 د.ع", "IQD 35000". Whole dinars: a fraction is rounded.
 */
export function readAmount(cell: string): CellNumber {
  const text = toLatinDigits(cell)
    .replace(/٬/g, ",")
    .replace(/٫/g, ".")
    .replace(/iqd|د\.?\s?ع|دينار|ع\.?\s?د/gi, "")
    .replace(/[\s,]/g, "");
  if (text === "") return { kind: "empty" };
  // Dots every three digits are thousands, never a fraction of a dinar.
  const plain = /^\d{1,3}(\.\d{3})+$/.test(text) ? text.replace(/\./g, "") : text;
  if (!/^\d+(\.\d+)?$/.test(plain)) return { kind: "bad" };
  return { kind: "number", value: Math.round(Number(plain)) };
}

/** What a money box holds; null while it is empty or not an amount. */
export function typedAmount(typed: string): number | null {
  const read = readAmount(typed);
  return read.kind === "number" ? read.value : null;
}

/** A money box's text with its thousands marked, while it is only digits. Anything else stays as it was typed. */
export function withCommas(typed: string): string {
  const digits = toLatinDigits(typed).replace(/[,٬\s]/g, "");
  return /^\d{1,15}$/.test(digits) ? formatCount(Number(digits)) : typed;
}

const DIGIT = /\p{Nd}/u;
/** Where the cursor stands in `written` after as many digits as stood before it in `typed`: new commas do not move it off its digit. */
export function caretAfterCommas(typed: string, caret: number, written: string): number {
  let left = [...typed.slice(0, caret)].filter((sign) => DIGIT.test(sign)).length;
  let at = 0;
  while (left > 0 && at < written.length) {
    if (DIGIT.test(written[at])) left -= 1;
    at += 1;
  }
  return at;
}
