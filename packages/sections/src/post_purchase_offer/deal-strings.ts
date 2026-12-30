// The deal page's fixed lines, in the short Iraqi shopper voice
// (apps/storefront/app/shopper-voice.test.ts reads this file). The lines a
// merchant may want to change (headline, badge, button) are section props.

import type { LocaleCode } from "@scheniders/shared";
import { useSay } from "../helpers/voice";

const STRINGS = {
  orderIn: { ar: "طلبك وصلنا", en: "We got your order", ku: "داواکاریەکەت گەیشت" },
  endsIn: { ar: "ينتهي بعد", en: "Ends in", ku: "کۆتایی دێت لە" },
  ladderTitle: { ar: "شوف شكد نزل السعر", en: "See how far the price dropped", ku: "سەیرکە نرخ چەند دابەزی" },
  ladderOriginal: { ar: "السعر الأصلي", en: "Original price", ku: "نرخی ڕەسەن" },
  ladderYours: { ar: "سعرك انت، بعد طلبك", en: "Your price, after your order", ku: "نرخی تۆ، دوای داواکاریەکەت" },
  ladderNote: {
    ar: "هذا السعر ينفتح بس بعد طلب، وما يرجع إذا طلعت من الصفحة.",
    en: "This price only opens after an order, and it won't come back once you leave.",
    ku: "ئەم نرخە تەنها دوای داواکاری دەکرێتەوە، و دوای ڕۆیشتن ناگەڕێتەوە.",
  },
  save: { ar: "توفّر {amount}", en: "You save {amount}", ku: "{amount} پاشەکەوت دەکەیت" },
  scentTitle: { ar: "ريحته من أول بخة", en: "How it smells, from the first spray", ku: "بۆنەکەی لە یەکەم پرژاندنەوە" },
  codTitle: { ar: "ما تدفع شي هسه", en: "Nothing to pay now", ku: "ئێستا هیچ ناپارێیت" },
  stepSameOrder: { ar: "ينضاف على نفس طلبك، بدون فورم ثاني", en: "Added to the same order, no second form", ku: "بۆ هەمان داواکاری زیاد دەکرێت، بێ فۆڕمی دووەم" },
  stepSameBox: { ar: "يوصلك ويا طلبك بنفس الكارتون", en: "Arrives with your order, in the same box", ku: "لەگەڵ داواکاریەکەت لە هەمان سندوق دێت" },
  stepSameBoxFree: {
    ar: "يوصلك ويا طلبك بنفس الكارتون، بدون توصيل زيادة",
    en: "Arrives with your order, in the same box, no extra delivery",
    ku: "لەگەڵ داواکاریەکەت لە هەمان سندوق دێت، بێ گەیاندنی زیادە",
  },
  stepCash: { ar: "تدفع للمندوب لما يوصلك، كاش", en: "Pay the courier in cash when it arrives", ku: "کاتێک گەیشت بە پارەی نەختینە بە گەیەنەر دەدەیت" },
  totalBecomes: { ar: "مجموع طلبك يصير", en: "Your order total becomes", ku: "کۆی داواکاریەکەت دەبێتە" },
  declineSave: { ar: "لا شكراً، ما أريد أوفّر {amount}", en: "No thanks, I don't want to save {amount}", ku: "نەخێر سوپاس، نامەوێت {amount} پاشەکەوت بکەم" },
  lastTitle: { ar: "لا تفوتك آخر فرصة", en: "Last chance, don't miss it", ku: "دوایین دەرفەت، لەدەستی مەدە" },
  lastPriceBack: { ar: "بعد ما تطلع، السعر يرجع", en: "Once you leave, the price goes back to", ku: "دوای ڕۆیشتن، نرخ دەگەڕێتەوە بۆ" },
  lastOriginal: { ar: "والسعر الأصلي", en: "And the original price", ku: "و نرخی ڕەسەن" },
  lastAccept: { ar: "إي، ضيفه قبل لا يطير", en: "Yes, add it before it's gone", ku: "بەڵێ، زیادی بکە پێش ئەوەی بڕوات" },
  /** The story page's last chance names the product: it may be another
   *  perfume than the first offer. */
  lastAcceptName: { ar: "إي، ضيف {name} قبل لا يطير", en: "Yes, add {name} before it's gone", ku: "بەڵێ، {name} زیاد بکە پێش ئەوەی بڕوات" },
  lastDecline: { ar: "لا شكراً، روح لطلبي", en: "No thanks, take me to my order", ku: "نەخێر سوپاس، بمبە بۆ داواکاریەکەم" },
  skip: { ar: "لا شكراً", en: "No thanks", ku: "نەخێر سوپاس" },
  addedTitle: { ar: "انضاف لطلبك", en: "Added to your order", ku: "زیادکرا بۆ داواکاریەکەت" },
  addedNew: { ar: "جديد", en: "New", ku: "نوێ" },
  addedTotal: { ar: "مجموع طلبك هسه", en: "Your order total now", ku: "کۆی داواکاریەکەت ئێستا" },
  addedCash: {
    ar: "تدفعه كاش للمندوب لما يوصلك، ويا باقي طلبك.",
    en: "Pay it in cash to the courier when it arrives, with the rest of your order.",
    ku: "کاتێک گەیشت بە نەختینە بە گەیەنەر دەیدەیت، لەگەڵ باقی داواکاریەکەت.",
  },
  addedDone: { ar: "تمام، شوف طلبي", en: "Great, show my order", ku: "باشە، داواکاریەکەم نیشان بدە" },
  addError: { ar: "ما كدرنا نضيفه. طلبك مثل ما هو.", en: "Couldn't add it. Your order is unchanged.", ku: "نەمانتوانی زیادی بکەین. داواکاریەکەت وەک خۆیەتی." },
  dealEnded: { ar: "العرض خلص. طلبك مثل ما هو.", en: "This offer has ended. Your order is unchanged.", ku: "ئەم ئۆفەرە کۆتایی هات. داواکاریەکەت وەک خۆیەتی." },
} as const satisfies Record<string, Record<"ar" | "en" | "ku", string>>;

export type DealStringKey = keyof typeof STRINGS;

/** The deal's fixed lines as this store says them, their `{token}` slots
 *  filled last: a product's name is nobody's to change. */
export function useDealWords(locale: LocaleCode): (key: DealStringKey, vars?: Record<string, string>) => string {
  const say = useSay(locale);
  return (key, vars) => {
    let out = say(STRINGS[key]);
    for (const [k, v] of Object.entries(vars ?? {})) out = out.split(`{${k}}`).join(v);
    return out;
  };
}
