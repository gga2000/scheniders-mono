// The words of the shared basket («اطلبوا سوا») on the store's own pages: the
// bar while they shop and the cards in the cart. The basket's own page has its
// words in the storefront (components/baskets/group-strings.ts), and those that
// go out with the link are in @scheniders/shared/group-basket.
// `{basket}` is its title, «سلة علي».

import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { formatPieces } from "../helpers/format";

export const GROUP_STRINGS = {
  // The cart, before there is a basket
  together: { en: "Order together", ar: "اطلبوا سوا", ku: "پێکەوە داوا بکەن" },
  togetherBody: {
    en: "Send your basket to family or friends, and everyone adds from their own phone. One delivery, one person pays.",
    ar: "دز سلتك لأهلك أو ربعك، وكلمن يضيف من موبايله. توصيلة وحدة وواحد يدفع.",
    ku: "سەبەتەکەت بۆ ماڵەوە یان هاوڕێکانت بنێرە، هەر یەکە لە مۆبایلی خۆیەوە زیاد دەکات. یەک گەیاندن و یەک کەس پارە دەدات.",
  },
  makeOne: { en: "Make it one basket", ar: "سوّيها سلة وحدة", ku: "بیکە بە یەک سەبەتە" },
  yourName: { en: "Your name", ar: "اسمك", ku: "ناوت" },
  nameWhy: { en: "So the others know who added what", ar: "حتى يعرفون منو ضاف شنو", ku: "تا ئەوانی تر بزانن کێ چی زیاد کردووە" },
  nameMissing: { en: "Write your name", ar: "اكتب اسمك", ku: "ناوت بنووسە" },
  failed: { en: "That didn't go through. Try again.", ar: "ما كدرنا نسويها. جرّب مرة ثانية.", ku: "نەتوانرا. دووبارە هەوڵ بدەرەوە." },

  // The cart of somebody in a basket
  yours: { en: "Your part of {basket}", ar: "هاي قطعك من {basket}", ku: "ئەمە بەشی تۆیە لە {basket}" },
  yoursBody: { en: "Everything here joins the basket.", ar: "كل اللي هنا ينضاف للسلة سوا.", ku: "هەموو ئەوەی لێرەیە دەچێتە ناو سەبەتەکە." },
  noneYet: { en: "You're in {basket}", ar: "إنت ب{basket}", ku: "تۆ لە {basket}دایت" },
  noneYetBody: { en: "What you add from the store goes into it.", ar: "اللي تضيفه من المتجر يروح إلها.", ku: "ئەوەی لە فرۆشگاکە زیادی دەکەیت دەچێتە ناوی." },
  open: { en: "See {basket}", ar: "شوف {basket}", ku: "{basket} ببینە" },
  alone: { en: "Order on my own", ar: "أطلب وحدي", ku: "بە تەنیا داوا دەکەم" },

  // The bar while they shop
  inIt: { en: "{pieces} in it", ar: "بيها {pieces}", ku: "{pieces}ی تێدایە" },
  inItSee: { en: "{pieces} in it, see it", ar: "بيها {pieces}، شوفها", ku: "{pieces}ی تێدایە، بیبینە" },
  empty: { en: "Nothing in it yet", ar: "بعد ما بيها شي", ku: "هێشتا هیچی تێدا نییە" },
  add: { en: "Add to it", ar: "ضيفها للسلة", ku: "زیادی بکە" },
  added: { en: "Added", ar: "انضافت", ku: "زیاد کرا" },
  soldOut: { en: "Sold out", ar: "خلصت", ku: "تەواو بوو" },
  noMore: { en: "No more left", ar: "ماكو بعد", ku: "زیاتر نەماوە" },

  // The basket closed while they shopped
  went: { en: "{basket} is ordered", ar: "انطلبت {basket}", ku: "{basket} داوا کرا" },
  wentSee: { en: "See who took what", ar: "شوف منو أخذ شنو", ku: "ببینە کێ چی بردووە" },
  over: { en: "{basket} ran out of time", ar: "خلص وقت {basket}", ku: "کاتی {basket} تەواو بوو" },
  overBody: { en: "Your pieces are still in your cart.", ar: "قطعك بقت بسلتك.", ku: "پارچەکانت لە سەبەتەکەتدا ماون." },
  close: { en: "Close", ar: "إغلاق", ku: "داخستن" },
} as const;

export type GroupStringKey = keyof typeof GROUP_STRINGS;

/** One of the words, with its `{name}` tokens filled. */
export const gs = (key: GroupStringKey, locale: LocaleCode, vars: Record<string, string> = {}): string =>
  resolveI18n(GROUP_STRINGS[key], locale).replace(/\{(\w+)\}/g, (token, name: string) => vars[name] ?? token);

/** «3 قطع». Kurdish counts without a plural. */
export const groupPieces = (count: number, locale: LocaleCode): string => (locale === "ku" ? `${count} پارچە` : formatPieces(count, locale));
