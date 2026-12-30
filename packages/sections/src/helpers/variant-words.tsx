// =====================================================================
// The words of a bought variant, its size apart
// =====================================================================
// A line of the cart knows its variant by one name ("بني / 41"), which the
// product editor writes from the options' values. A look can print the size
// on its own, so it stands in a tag of its own here, after the other values.
// =====================================================================

import type { CSSProperties } from "react";

/** What the product editor writes between two values. */
const BETWEEN = " / ";

const NUMBER = "[\\d\\u0660-\\u0669]{1,3}(?:[.,][\\d\\u0660-\\u0669])?";
const LETTERS = "(?:\\d?x{0,4}[sl]|m)";
/** "41", "41.5", "36-37", "M", "3XL", "S/M". */
const SIZE = new RegExp(`^(?:${NUMBER}(?:[-–]${NUMBER})?|${LETTERS}(?:[-/]${LETTERS})?)$`, "i");

/** The variant's name as its size and the rest of it, each empty where the
 *  name does not say one. */
export function cutVariant(name: string): { rest: string; size: string } {
  const values = name.split(BETWEEN).map((value) => value.trim());
  return {
    rest: values.filter((value) => !SIZE.test(value)).join(BETWEEN),
    size: values.filter((value) => SIZE.test(value)).join("/"),
  };
}

export function VariantWords({ name, before }: { name: string; /** What parts it from the words before it. */ before?: string }) {
  const { rest, size } = cutVariant(name);
  return (
    <>
      {before && <span data-variant-sep="">{before}</span>}
      {rest && <span data-variant-rest="">{rest}</span>}
      {rest && size && <span data-variant-sep="">{BETWEEN}</span>}
      {size && (
        <bdi data-variant-size="" style={{ "--chars": size.length } as CSSProperties}>
          {size}
        </bdi>
      )}
    </>
  );
}
