// One of a product's details as the shop wrote it.

import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { attributeValueText } from "../../helpers/key-spec";
import type { Product } from "../../types";

/** Empty when the shop did not write it. A measure keeps every digit that was
 *  typed: gold is paid for by the hundredth of a gram. */
export function stated(product: Product, key: string, locale: LocaleCode): string {
  const a = product.attributes?.find((x) => x.def.key === key);
  if (!a) return "";
  return a.kind === "range" ? `${a.value} ${resolveI18n(a.def.unit_i18n, locale)}`.trim() : attributeValueText(a, locale);
}
