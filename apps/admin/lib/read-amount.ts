import { toLatinDigits } from "@scheniders/shared/phone";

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
