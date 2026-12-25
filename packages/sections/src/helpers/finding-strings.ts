// The words of the finding sections that a merchant does not edit.

import { resolveI18n } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";

const STRINGS = {
  noPhoto: { en: "No image", ar: "ماكو صورة", ku: "وێنە نییە" },
  view: { en: "See it", ar: "شوفه", ku: "بیبینە" },
  clear: { en: "Clear", ar: "امسح", ku: "بیسڕەوە" },
  clearLabel: { en: "Clear the products you saw", ar: "امسح المنتجات اللي شفتها", ku: "ئەو بەرهەمانە بسڕەوە کە بینیوتن" },

  nearTitle: { en: "Close to it, in stock now", ar: "قريب منه عدنا", ku: "نزیک لەوە هەمانە" },
  someTitle: { en: "From our products", ar: "من منتجاتنا", ku: "لە بەرهەمەکانمان" },
  wishTitle: { en: "Tell us what you want", ar: "اكتبلنا شنو تريد", ku: "بۆمان بنووسە چیت دەوێت" },
  wishBody: { en: "If we get it, we'll tell you.", ar: "وإذا جبناه نخبرك.", ku: "ئەگەر هێنامان ئاگادارت دەکەینەوە." },
  wishField: { en: "What are you looking for?", ar: "شنو تدوّر؟", ku: "بەدوای چیدا دەگەڕێیت؟" },
  wishPhone: { en: "Your number, so we can tell you", ar: "رقمك حتى نخبرك", ku: "ژمارەکەت بۆ ئەوەی ئاگادارت بکەینەوە" },
  wishSend: { en: "Send my request", ar: "دز طلبي", ku: "داواکارییەکەم بنێرە" },
  wishDone: { en: "The store got your request.", ar: "طلبك وصل للمتجر.", ku: "داواکارییەکەت گەیشتە فرۆشگا." },
  wishDonePhone: { en: "If we get it, we'll tell you on your number.", ar: "إذا جبناه نخبرك على رقمك.", ku: "ئەگەر هێنامان لەسەر ژمارەکەت ئاگادارت دەکەینەوە." },

  ask: { en: "Ask about this product", ar: "اسأل عن المنتج", ku: "دەربارەی بەرهەمەکە بپرسە" },
  askField: { en: "Your question", ar: "سؤالك", ku: "پرسیارەکەت" },
  askExample: { en: "Example: how long does it last?", ar: "مثل: شكد يثبت؟", ku: "نموونە: چەند دەمێنێتەوە؟" },
  askPhone: { en: "Your number, if you want the answer there", ar: "رقمك إذا تريد الجواب يوصلك", ku: "ژمارەکەت ئەگەر دەتەوێت وەڵامەکەت پێ بگات" },
  phonePrivate: { en: "Nobody sees your number but the store.", ar: "رقمك ما يظهر لأحد، بس المتجر يشوفه.", ku: "ژمارەکەت تەنها فرۆشگا دەیبینێت." },
  askSend: { en: "Send the question", ar: "دز السؤال", ku: "پرسیارەکە بنێرە" },
  askPending: { en: "The store got your question. The answer shows here.", ar: "سؤالك وصل للمتجر، والجواب يطلع هنا.", ku: "پرسیارەکەت گەیشتە فرۆشگا، وەڵامەکە لێرە دەردەکەوێت." },
  storeAnswer: { en: "The store's answer", ar: "جواب المتجر", ku: "وەڵامی فرۆشگا" },
  moreQuestions: { en: "Show all the questions", ar: "شوف كل الأسئلة", ku: "هەموو پرسیارەکان ببینە" },
  noQuestions: { en: "No questions yet. Ask, and the store answers.", ar: "ماكو أسئلة بعد. اسأل والمتجر يجاوبك.", ku: "هێشتا پرسیار نییە. بپرسە و فرۆشگا وەڵامت دەداتەوە." },

  optional: { en: "optional", ar: "اختياري", ku: "ئارەزوومەندانە" },
  phoneExample: { en: "07701234567", ar: "07701234567", ku: "07701234567" },
  sending: { en: "Sending…", ar: "دا ندز…", ku: "دەنێردرێت…" },
  tooShort: { en: "Write a little more.", ar: "اكتب شوية أكثر.", ku: "کەمێک زیاتر بنووسە." },
  badPhone: { en: "Check the number: 11 digits starting with 07.", ar: "راجع الرقم: 11 رقم يبدي بـ 07.", ku: "ژمارەکە بپشکنە: 11 ژمارە، بە 07 دەست پێ دەکات." },
  tooMany: { en: "You sent a lot. Wait a little and try again.", ar: "دزيت هواية. انتظر شوية وجرّب مرة ثانية.", ku: "زۆرت نارد. کەمێک چاوەڕێ بکە و دووبارە هەوڵ بدەوە." },
  failed: { en: "It didn't send. Try again.", ar: "ما كدرنا ندزه. جرّب مرة ثانية.", ku: "نەنێردرا. دووبارە هەوڵ بدەوە." },
} as const;

export type FindingString = keyof typeof STRINGS;

export function findingString(key: FindingString, locale: LocaleCode): string {
  return resolveI18n(STRINGS[key], locale);
}
