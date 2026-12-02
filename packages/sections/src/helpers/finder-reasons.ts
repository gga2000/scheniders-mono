// =====================================================================
// Finder reasons — why the quiz picked this product
// =====================================================================
// The one-line reason under the finder's pick lists the answers the
// product actually meets, in the shopper's own words (the answer labels
// they tapped). An answer the product only comes close to is left out:
// the line says what is true of the product, never more.
// =====================================================================

import {
  answerCloseness,
  resolveI18n,
  type FinderAnswer,
  type I18nString,
  type LocaleCode,
  type ResolvedProductAttribute,
} from "@scheniders/shared";

interface FinderQuestionLike {
  attribute_key: string;
  answers: readonly { value: string; label_i18n: I18nString }[];
}

export function finderReasons(
  attributes: readonly ResolvedProductAttribute[],
  answers: readonly FinderAnswer[],
  questions: readonly FinderQuestionLike[],
  locale: LocaleCode,
): string[] {
  const byKey = new Map(attributes.map((a) => [a.def.key, a]));
  const out: string[] = [];
  for (const answer of answers) {
    const attr = byKey.get(answer.attribute_key);
    if (!attr || answerCloseness(attr, answer.value) !== 1) continue;
    const label = questions
      .find((q) => q.attribute_key === answer.attribute_key)
      ?.answers.find((a) => a.value === answer.value)?.label_i18n;
    const text = label ? resolveI18n(label, locale).trim() : "";
    if (text) out.push(text);
  }
  return out;
}
