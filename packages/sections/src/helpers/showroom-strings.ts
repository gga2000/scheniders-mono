// =====================================================================
// Showroom strings — the small fixed words of the Showroom pieces
// =====================================================================
// Used by the room hero, the showroom cards, the "will it fit?" preview,
// the order timeline and the ask buttons. Every label a merchant sees in
// the editor is a section prop; these are only the words around them.
// Every key has ar, en and ku.
// =====================================================================

import type { LocaleCode } from "@scheniders/shared";
import { whatsappDigits } from "./whatsapp";

const STRINGS = {
  made_to_order: { ar: "حسب الطلب", en: "Made to order", ku: "بەپێی داواکاری" },
  show_sizes: { ar: "بيّن القياسات", en: "Show measurements", ku: "پیوانەکان پیشان بدە" },
  hide_sizes: { ar: "خفّي القياسات", en: "Hide measurements", ku: "پیوانەکان بشارەوە" },
  approx: { ar: "معاينة تقريبية", en: "Approximate preview", ku: "پیشاندانی نزیکەیی" },
  you: { ar: "أنت · {cm} سم", en: "You · {cm} cm", ku: "تۆ · {cm} سم" },
  width: { ar: "العرض {cm}", en: "Width {cm}", ku: "پانی {cm}" },
  depth: { ar: "العمق {cm}", en: "Depth {cm}", ku: "قووڵی {cm}" },
  height: { ar: "الارتفاع {cm}", en: "Height {cm}", ku: "بەرزی {cm}" },
  drawn_size: { ar: "مرسومة بحجم {label}", en: "Drawn at the {label} size", ku: "بە قەبارەی {label} کێشراوە" },
  cm: { ar: "{n} سم", en: "{n} cm", ku: "{n} سم" },
  fit_alt: {
    ar: "{name}، مرسومة بقياسها جنب شخص طوله {cm} سم",
    en: "{name}, drawn to scale next to a {cm} cm person",
    ku: "{name}، بە قەبارەی خۆی لە تەنیشت کەسێکی {cm} سم کێشراوە",
  },
  ask: { ar: "اسألنا", en: "Ask us", ku: "پرسیار بکە" },
  ask_message: { ar: "مرحبا، عندي سؤال عن {name}", en: "Hi, I have a question about {name}", ku: "سڵاو، پرسیارێکم هەیە دەربارەی {name}" },
  ask_store: { ar: "مرحبا، عندي سؤال", en: "Hi, I have a question", ku: "سڵاو، پرسیارێکم هەیە" },
  see_piece: { ar: "شوف القطعة", en: "See the piece", ku: "پارچەکە ببینە" },
  spot: { ar: "شوف {name}", en: "See {name}", ku: "{name} ببینە" },
} as const;

export type ShowroomStringKey = keyof typeof STRINGS;

export function showroomString(
  key: ShowroomStringKey,
  locale: LocaleCode,
  vars?: Record<string, string | number>,
): string {
  const entry = STRINGS[key];
  let out: string = entry[locale] ?? entry.ar;
  for (const [k, v] of Object.entries(vars ?? {})) out = out.split(`{${k}}`).join(String(v));
  return out;
}

/** A wa.me link to the store with a short question already typed, or null. */
export function askLink(phone: string | null, message: string): string | null {
  if (!phone) return null;
  return `https://wa.me/${whatsappDigits(phone)}?text=${encodeURIComponent(message)}`;
}
