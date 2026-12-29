// =====================================================================
// keySpecLine — one attribute as a short line on a product card
// =====================================================================
// The merchant picks which attribute a catalogue card shows under the
// name ("بطارية 40 ساعة"). Real values only: a product without that
// attribute shows no line, never a placeholder.
// =====================================================================

import { resolveI18n, type LocaleCode, type ResolvedProductAttribute } from "@scheniders/shared";

/** Counted from three to ten, an Arabic noun is in the plural: «6 أشهر», but «12 شهر». */
const FEW: Readonly<Record<string, string>> = {
  شهر: "أشهر",
  سنة: "سنين",
  يوم: "أيام",
  ساعة: "ساعات",
  دقيقة: "دقايق",
  شخص: "أشخاص",
  مقعد: "مقاعد",
  وردة: "وردات",
};
const countedUnit = (count: number, unit: string): string =>
  Number.isInteger(count) && count >= 3 && count <= 10 ? (FEW[unit] ?? unit) : unit;

/** What an attribute is called beside its value. The merchant types a bare
 *  number, so its name carries the unit for them («الضمان (شهر)»); next to
 *  «6 أشهر» it would be said twice. */
export function attributeLabel(a: ResolvedProductAttribute, locale: LocaleCode): string {
  const name = resolveI18n(a.def.name_i18n, locale).trim();
  if (a.kind !== "range") return name;
  // One language is enough to tell: "Battery (mAh)" is «البطارية (مللي أمبير)», and counts in mAh in both.
  const names: Record<string, string | undefined> = { ...a.def.name_i18n };
  const saysUnit = Object.entries(a.def.unit_i18n ?? {}).some(([lang, unit]) => !!unit?.trim() && !!names[lang]?.trim().endsWith(`(${unit.trim()})`));
  return saysUnit ? name.replace(/\s*\([^()]*\)$/, "") : name;
}

/** The value as a shopper reads it, with its unit when it has one. */
export function attributeValueText(a: ResolvedProductAttribute, locale: LocaleCode): string {
  switch (a.kind) {
    case "enum":
      return resolveI18n(a.option.label_i18n, locale).trim() || a.option.value;
    case "range": {
      const unit = resolveI18n(a.def.unit_i18n, locale).trim();
      const n = Number.isInteger(a.value) ? String(a.value) : a.value.toFixed(1);
      return unit ? `${n} ${countedUnit(a.value, unit)}` : n;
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
