// The sport shop's own small words. Whatever is longer is a setting of its
// section.

import type { LocaleCode } from "@scheniders/shared";

const WORDS = {
  goal: { ar: "گول!", en: "Goal!", ku: "گۆڵ!" },
  shoot: { ar: "شوت الطوبة", en: "Shoot the ball", ku: "تۆپەکە لێبدە" },
  pick_size: { ar: "اختار قياسك", en: "Pick your size", ku: "قەبارەکەت هەڵبژێرە" },
  pick_department: { ar: "اختار مركزك", en: "Pick your position", ku: "شوێنەکەت هەڵبژێرە" },
  in_size: { ar: "موجود بقياس {n}", en: "In stock in {n}", ku: "بەردەستە بە قەبارەی {n}" },
  next: { ar: "شوف بعد", en: "See more", ku: "زیاتر ببینە" },
  all: { ar: "كل القطع", en: "All pieces", ku: "هەموو پارچەکان" },
} satisfies Record<string, Record<"ar" | "en" | "ku", string>>;

export function pitchWord(key: keyof typeof WORDS, locale: LocaleCode, n?: string): string {
  const text: string = WORDS[key][locale];
  return n === undefined ? text : text.replace("{n}", n);
}

/** Digits and Latin letters are printed in the face for figures. */
export const inFigures = (label: string): boolean => /^[\x20-\x7e]+$/.test(label);
