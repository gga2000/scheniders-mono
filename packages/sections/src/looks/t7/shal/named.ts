import type { I18nString, LocaleCode } from "@scheniders/shared";
import { matchesQuery } from "../../../helpers/product-search";
import type { Product } from "../../../types";

/** The word this product answers to, in any of its languages: shops name
 *  their products in Arabic whatever language the shopper reads. */
export const namedIn = (p: Product, word: I18nString, locale: LocaleCode): string | undefined => [word.ar, word.en, word.ku].find((w) => w && matchesQuery(p, w, locale));
