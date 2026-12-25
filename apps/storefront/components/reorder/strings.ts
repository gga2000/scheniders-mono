import type { I18nString } from "@scheniders/shared";

// Every word of «نفس الطلب مرة ثانية», in the store's Iraqi voice
// (app/shopper-voice.test.ts holds it to that).

export const R = {
  // The card
  hello: { ar: "هلا {name}، نوّرتنا", en: "Welcome back, {name}", ku: "بەخێربێیتەوە، {name}" },
  helloThere: { ar: "هلا بيك، نوّرتنا", en: "Welcome back", ku: "بەخێربێیتەوە" },
  last: { ar: "آخر طلبك: {pieces}", en: "Your last order: {pieces}", ku: "دوایین داواکاریت: {pieces}" },
  again: { ar: "نفس الطلب مرة ثانية", en: "Same order again", ku: "هەمان داواکاری دووبارە" },
  notOpened: { ar: "ما كدرنا نفتح طلبك. جرّب مرة ثانية.", en: "We couldn't open your order. Try again.", ku: "نەمانتوانی داواکارییەکەت بکەینەوە. دووبارە هەوڵ بدەرەوە." },
  allGone: { ar: "اللي طلبته آخر مرة خلص هسه.", en: "What you ordered last time is sold out now.", ku: "ئەوەی جاری پێشوو داوات کرد ئێستا تەواو بووە." },

  // The order
  soldOut: { ar: "خلص هسه، شلناه من الطلب", en: "Sold out, we took it off", ku: "تەواو بوو، لە داواکارییەکە لامان برد" },
  changed: {
    ar: "تغيّر شي بطلبك. شوف المجموع واضغط مرة ثانية.",
    en: "Something in your order changed. Look at the total and tap again.",
    ku: "شتێک لە داواکارییەکەت گۆڕا. سەیری کۆی گشتی بکە و دووبارە کرتە بکە.",
  },

  // Somebody else's phone
  notYou: { ar: "مو إنت؟", en: "Not you?", ku: "تۆ نیت؟" },
  forget: { ar: "انسى معلوماتي من هذا الموبايل", en: "Forget my details on this phone", ku: "زانیارییەکانم لەم مۆبایلە بسڕەوە" },
  forgotten: { ar: "نسينا معلوماتك من هذا الموبايل.", en: "We forgot your details on this phone.", ku: "زانیارییەکانتمان لەم مۆبایلە سڕییەوە." },
  notForgotten: { ar: "ما كدرنا نمسح معلوماتك. جرّب مرة ثانية.", en: "We couldn't clear your details. Try again.", ku: "نەمانتوانی زانیارییەکانت بسڕینەوە. دووبارە هەوڵ بدەرەوە." },
} satisfies Record<string, I18nString>;
