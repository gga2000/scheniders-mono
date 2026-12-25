import { resolveI18n, type I18nString, type LocaleCode } from "@scheniders/shared";

export interface OrderStep {
  title_i18n: I18nString;
  body_i18n?: I18nString;
}

/** What happens after an order in every store on the platform: the default
 *  words of each look's own steps section. */
export const ORDER_STEPS: OrderStep[] = [
  {
    title_i18n: { ar: "تطلب من المتجر", en: "You order from the store", ku: "لە فرۆشگاکە داوا دەکەیت" },
    body_i18n: { ar: "تكتب اسمك ورقمك وعنوانك. ما تدفع شي هسه.", en: "Your name, number and address. Nothing to pay now.", ku: "ناو و ژمارە و ناونیشانت بنووسە. ئێستا هیچ نادەیت." },
  },
  {
    title_i18n: { ar: "نتواصل وياك ونأكد", en: "We contact you to confirm", ku: "پەیوەندیت پێوە دەکەین و دڵنیای دەکەینەوە" },
    body_i18n: { ar: "وأجرة التوصيل تشوفها قبل ما تأكد الطلب.", en: "You see the delivery fee before you place the order.", ku: "کرێی گەیاندن پێش ناردنی داواکاری دەبینیت." },
  },
  {
    title_i18n: { ar: "يوصلك وتدفع كاش", en: "It arrives and you pay cash", ku: "دەگاتە لات و بە کاش پارە دەدەیت" },
    body_i18n: { ar: "الدفع عند الاستلام، للمندوب.", en: "Cash on delivery, to the courier.", ku: "پارەدان لە کاتی وەرگرتن، بە نێردەرەکە." },
  },
];

/** The steps that say something. `field`: where each one's words are kept. */
export function resolveSteps(steps: OrderStep[], locale: LocaleCode): { title: string; body: string; field: string }[] {
  return steps
    .map((s, i) => ({ title: resolveI18n(s.title_i18n, locale), body: resolveI18n(s.body_i18n, locale), field: `steps[${i}]` }))
    .filter((s) => s.title);
}
