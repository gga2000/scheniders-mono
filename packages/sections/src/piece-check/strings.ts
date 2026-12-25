import type { LocaleCode } from "@scheniders/shared";

// The words of the store's «تأكد من قطعتك» page. It promises one thing only:
// the piece left this shop. Whether its maker is real is not ours to say.
export const CHECK_STRINGS = {
  title: { en: "Check your piece", ar: "تأكد من قطعتك", ku: "لە پارچەکەت دڵنیا بەوە" },
  typeIt: { en: "Type the number on the box", ar: "اكتب الرقم الموجود على العلبة", ku: "ژمارەی سەر قوتووەکە بنووسە" },
  number: { en: "Piece number", ar: "رقم القطعة", ku: "ژمارەی پارچە" },
  check: { en: "Check", ar: "افحص", ku: "بپشکنە" },
  sold: { en: "This piece is from us", ar: "هاي القطعة من عدنا", ku: "ئەم پارچەیە لە ئێمەوەیە" },
  soldOn: { en: "Sold on", ar: "انباعت", ku: "فرۆشراوە لە" },
  checked: { en: "Checked", ar: "انفحصت", ku: "پشکنراوە" },
  first: { en: "For the first time", ar: "أول مرة", ku: "بۆ یەکەم جار" },
  timesFrom: { en: "{times} from {phones}", ar: "{times} من {phones}", ku: "{times} لە {phones}" },
  note: { en: "This page tells you the piece left our shop", ar: "هاي الصفحة تكلك إن القطعة طلعت من متجرنا", ku: "ئەم پەڕەیە پێت دەڵێت پارچەکە لە فرۆشگاکەمان دەرچووە" },
  copied: { en: "Careful, this code was copied", ar: "انتبه، الكود منسوخ", ku: "ئاگادار بە، کۆدەکە کۆپی کراوە" },
  copiedBody: { en: "It was checked {checks}, so yours may not be from us", ar: "انفحص {checks}، فممكن قطعتك مو من عدنا", ku: "{checks} پشکنراوە، لەوانەیە پارچەکەت لە ئێمەوە نەبێت" },
  notSold: { en: "This piece is not marked as sold", ar: "القطعة مو مسجّلة مباعة", ku: "ئەم پارچەیە وەک فرۆشراو تۆمار نەکراوە" },
  notSoldBody: { en: "The code is ours. Ask us and we'll look it up", ar: "الكود من عدنا. اسألنا ونتأكدلك", ku: "کۆدەکە هی ئێمەیە. لێمان بپرسە و بۆت دڵنیا دەبینەوە" },
  unknown: { en: "We don't know this number", ar: "ما نعرف هذا الرقم", ku: "ئەم ژمارەیە ناناسین" },
  unknownBody: { en: "Look at the number again and type it here", ar: "شوف الرقم زين واكتبه هنا", ku: "دووبارە سەیری ژمارەکە بکە و لێرە بینووسە" },
  busy: { en: "Too many checks just now", ar: "صارت فحوصات هواي", ku: "پشکنینی زۆر کرا" },
  busyBody: { en: "Try again in an hour", ar: "جرّب مرة ثانية ورا ساعة", ku: "دوای کاتژمێرێک دووبارە هەوڵ بدەوە" },
  ask: { en: "Ask the shop", ar: "اسأل المتجر", ku: "لە فرۆشگاکە بپرسە" },
  askMessage: { en: "Hi, I want to check a piece I have. Its number is {number}", ar: "هلا، أريد أتأكد من قطعة عندي، رقمها {number}", ku: "سڵاو، دەمەوێت لە پارچەیەک دڵنیا بمەوە، ژمارەکەی {number}" },
} as const;

export type PieceCheckString = keyof typeof CHECK_STRINGS;

export function pieceCheckString(key: PieceCheckString, locale: LocaleCode, vars: Record<string, string> = {}): string {
  return CHECK_STRINGS[key][locale].replace(/\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
}

/** «مرة وحدة، مرتين، 5 مرات، 40 مرة» */
function timesText(count: number, locale: LocaleCode): string {
  if (locale === "en") return count === 1 ? "once" : `${count} times`;
  if (locale === "ku") return `${count} جار`;
  if (count === 1) return "مرة وحدة";
  if (count === 2) return "مرتين";
  return count <= 10 ? `${count} مرات` : `${count} مرة`;
}

function phonesText(count: number, locale: LocaleCode): string {
  if (locale === "en") return `${count} phones`;
  if (locale === "ku") return `${count} مۆبایل`;
  if (count === 2) return "تلفونين";
  return count <= 10 ? `${count} تلفونات` : `${count} تلفون`;
}

/** How often a piece was checked, and from how many phones once it is more than one. */
export function checksText(times: number, phones: number, locale: LocaleCode): string {
  if (phones <= 1) return timesText(times, locale);
  return pieceCheckString("timesFrom", locale, { times: timesText(times, locale), phones: phonesText(phones, locale) });
}

const DAY_LOCALE: Record<LocaleCode, string> = { ar: "ar-IQ-u-nu-latn", ku: "ckb-IQ-u-nu-latn", en: "en-GB" };

/** «12 كانون الأول», with its year once that is over. `day` is a Baghdad date. */
export function soldDay(day: string, today: string, locale: LocaleCode): string {
  return new Intl.DateTimeFormat(DAY_LOCALE[locale], {
    day: "numeric",
    month: "long",
    ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}
