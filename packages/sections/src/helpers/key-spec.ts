// =====================================================================
// keySpecLine — one attribute as a short line on a product card
// =====================================================================
// The merchant picks which attribute a catalogue card shows under the
// name ("بطارية 40 ساعة"). Real values only: a product without that
// attribute shows no line, never a placeholder.
// =====================================================================

import { resolveI18n, type LocaleCode, type ResolvedProductAttribute } from "@scheniders/shared";

/** The value as a shopper reads it, with its unit when it has one. */
export function attributeValueText(a: ResolvedProductAttribute, locale: LocaleCode): string {
  switch (a.kind) {
    case "enum":
      return resolveI18n(a.option.label_i18n, locale).trim() || a.option.value;
    case "range": {
      const unit = resolveI18n(a.def.unit_i18n, locale).trim();
      const n = Number.isInteger(a.value) ? String(a.value) : a.value.toFixed(1);
      return unit ? `${n} ${unit}` : n;
    }
    case "text":
      return resolveI18n(a.value, locale).trim();
    case "boolean":
      return a.value ? resolveI18n(a.def.name_i18n, locale).trim() : "";
    case "group_list":
      return Object.values(a.value).flat().slice(0, 3).join("، ");
  }
}

export function keySpecLine(
  attributes: readonly ResolvedProductAttribute[] | undefined,
  key: string | undefined,
  locale: LocaleCode,
): string {
  if (!key || !attributes) return "";
  const a = attributes.find((x) => x.def.key === key);
  if (!a) return "";
  const value = attributeValueText(a, locale);
  if (!value) return "";
  // Only a bare number needs its attribute's name ("البطارية 40 ساعة"); a
  // word, an option or a yes/no already says what it is ("تايب سي").
  if (a.kind !== "range") return value;
  const name = resolveI18n(a.def.name_i18n, locale).trim();
  return name ? `${name} ${value}` : value;
}
