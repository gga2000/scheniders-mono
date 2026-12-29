// The abaya shop's own small words. Whatever is longer is a setting of its
// section. The shop speaks to women.

import type { LocaleCode } from "@scheniders/shared";

type Words = Record<"ar" | "en" | "ku", string>;

const WORDS = {
  cm: { ar: "سم", en: "cm", ku: "سم" },
  size: { ar: "قياس {n}", en: "Size {n}", ku: "قەبارەی {n}" },
  yours: { ar: "قياسچ", en: "Your size", ku: "قەبارەکەت" },
  length: { ar: "طول العباية {n}\u00a0سم", en: "{n}\u00a0cm long", ku: "درێژی {n}\u00a0سم" },
  see: { ar: "شوفي القطع", en: "See the pieces", ku: "پارچەکان ببینە" },
  all: { ar: "كل القطع", en: "All pieces", ku: "هەموو پارچەکان" },
  pick_it: { ar: "موجود، اختاريه", en: "In stock, pick it", ku: "هەیە، هەڵیبژێرە" },
  not_here: { ar: "ماكو بهالقطعة هسه", en: "Not in this piece now", ku: "ئێستا لەم پارچەیەدا نییە" },
  others: { ar: "شوفي غيرها", en: "See others", ku: "ئەوانی تر ببینە" },
} satisfies Record<string, Words>;

export function railWord(key: keyof typeof WORDS, locale: LocaleCode, n?: string | number): string {
  const text: string = WORDS[key][locale];
  return n === undefined ? text : text.replace("{n}", String(n));
}
