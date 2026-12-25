import { governorateLabel, offerIsLive, type GovernorateCode, type LocaleCode, type OfferRule } from "@scheniders/shared";
import { formatPrice } from "@scheniders/sections/helpers/format";
import { readsRtl } from "@scheniders/sections/helpers/reading";
import { storeOffersOn } from "./offer-gate";
import { offerKeyForPages, visitorOffers, type OfferKeyAnswer } from "./offer-key";

// The words of the strip that tells a shopper their code is on, what it gives
// and from which amount. Only the shop's own three languages.

export interface OfferStrip {
  tone: "on" | "ended";
  title: string;
  /** What it gives and its condition; empty when it only names a creator. */
  detail: string;
  remove: string;
  /** Its words read right to left. */
  rtl: boolean;
}

type Words = Record<LocaleCode, string>;
const W = {
  partnerOn: { ar: "خصم {x} مفعّل", en: "{x}'s discount is on", ku: "داشکاندنی {x} چالاکە" },
  codeOn: { ar: "كود {x} مفعّل", en: "Code {x} is on", ku: "کۆدی {x} چالاکە" },
  linkOn: { ar: "عرضك مفعّل", en: "Your offer is on", ku: "ئۆفەرەکەت چالاکە" },
  ended: { ar: "كود {x} خلص، والأسعار العادية هي الشغالة", en: "Code {x} is over, normal prices apply", ku: "کۆدی {x} تەواو بوو، نرخە ئاساییەکان کاران" },
  endedLink: { ar: "هذا العرض خلص، والأسعار العادية هي الشغالة", en: "This offer is over, normal prices apply", ku: "ئەم ئۆفەرە تەواو بوو، نرخە ئاساییەکان کاران" },
  remove: { ar: "شيل الكود", en: "Remove the code", ku: "کۆدەکە لاببە" },
  percent: { ar: "خصم {v}%", en: "{v}% off", ku: "{v}% داشکاندن" },
  amount: { ar: "خصم {v} على كل قطعة", en: "{v} off each piece", ku: "{v} داشکاندن بۆ هەر پارچەیەک" },
  order_amount: { ar: "خصم {v} على الطلب", en: "{v} off the order", ku: "{v} داشکاندن لە داواکارییەکە" },
  fixed_price: { ar: "القطعة بـ{v}", en: "{v} a piece", ku: "هەر پارچەیەک بە {v}" },
  free_delivery: { ar: "توصيل مجاني", en: "Free delivery", ku: "گەیاندنی بەخۆڕایی" },
  delivery_fee: { ar: "التوصيل بـ{v}", en: "Delivery for {v}", ku: "گەیاندن بە {v}" },
  some: { ar: "على منتجات مختارة", en: "on chosen products", ku: "لەسەر بەرهەمە هەڵبژێردراوەکان" },
  from: { ar: "من {v} وفوق", en: "from {v}", ku: "لە {v} بەرەوژوور" },
  pieces: { ar: "من {v} قطع وفوق", en: "from {v} pieces", ku: "لە {v} پارچە بەرەوژوور" },
  left: { ar: "باقي {v}", en: "{v} left", ku: "{v} ماوە" },
} satisfies Record<string, Words>;

const say = (words: Words, locale: LocaleCode, x = ""): string => words[locale].replace("{x}", x).replace("{v}", x);

/** "10% off, on chosen products, from 50,000". */
export function offerWords(rule: OfferRule, left: number | null, locale: LocaleCode): string {
  const { reward, condition, scope } = rule;
  const value =
    reward.kind === "free_delivery" ? "" : reward.kind === "percent" ? String(reward.value) : formatPrice(reward.value, locale);
  const places = (condition.governorates ?? []).map((g: GovernorateCode) => governorateLabel(g, locale));
  return [
    say(W[reward.kind], locale, value),
    scope.kind === "store" ? "" : say(W.some, locale),
    condition.minSubtotalIqd ? say(W.from, locale, formatPrice(condition.minSubtotalIqd, locale)) : "",
    condition.minPieces && condition.minPieces > 1 ? say(W.pieces, locale, String(condition.minPieces)) : "",
    places.length > 0 && places.length <= 3 ? places.join(locale === "en" ? ", " : "، ") : "",
    left !== null ? say(W.left, locale, String(left)) : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export function offerStrip(answer: OfferKeyAnswer, locale: LocaleCode, now: Date): OfferStrip | null {
  const line = { remove: say(W.remove, locale), rtl: readsRtl(locale) };
  const { key, code, kind } = answer;
  const rule = key?.rule ?? null;
  if (rule && offerIsLive(rule, now) === "live") {
    const title = key?.partnerName
      ? say(W.partnerOn, locale, key.partnerName)
      : kind === "link"
        ? say(W.linkOn, locale)
        : say(W.codeOn, locale, code);
    return { tone: "on", title, detail: offerWords(rule, key?.left ?? null, locale), ...line };
  }
  // A code that opens nothing: typed, the shopper is told it was taken; a
  // link promised nothing, so nothing is said.
  if (!answer.over) return kind === "code" ? { tone: "on", title: say(W.codeOn, locale, code), detail: "", ...line } : null;
  return { tone: "ended", title: kind === "link" ? say(W.endedLink, locale) : say(W.ended, locale, code), detail: "", ...line };
}

/** The strip for this request's shopper; null when they came with no code. */
export async function offerStripFor(tenantId: string, locale: LocaleCode): Promise<OfferStrip | null> {
  const { code } = await visitorOffers(tenantId);
  if (!code) return null;
  const [answer, on] = await Promise.all([offerKeyForPages(tenantId, code), storeOffersOn(tenantId)]);
  return answer && on ? offerStrip(answer, locale, new Date()) : null;
}
