// =====================================================================
// Gift strings — the small fixed words of the Gifts pieces
// =====================================================================
// Used by the occasion picker and the gift flow. Every label a merchant
// sees in the editor is a section prop; these are only the words around
// them. Every key has ar, en and ku.
// =====================================================================

import type { LocaleCode } from "@scheniders/shared";

const STRINGS = {
  all_gifts: { ar: "كل الهدايا", en: "All gifts", ku: "هەموو دیارییەکان" },
  fit_count: { ar: "{n} هدايا تناسب {occasion}", en: "{n} gifts for {occasion}", ku: "{n} دیاری بۆ {occasion}" },
  fit_one: { ar: "هدية وحدة تناسب {occasion}", en: "1 gift for {occasion}", ku: "1 دیاری بۆ {occasion}" },
  give_it: { ar: "أهديها", en: "Gift it", ku: "بیکە بە دیاری" },
  give_name: { ar: "أهدي {name}", en: "Gift {name}", ku: "{name} بکە بە دیاری" },
  sold_out: { ar: "خلصت", en: "Sold out", ku: "نەماوە" },
  see_all: { ar: "شوف كل الهدايا", en: "See every gift", ku: "هەموو دیارییەکان ببینە" },
  choose_first: { ar: "اختار الخيار أول.", en: "Choose an option first.", ku: "سەرەتا هەڵبژاردەیەک دیاری بکە." },
  back: { ar: "رجوع", en: "Back", ku: "گەڕانەوە" },
  close: { ar: "سكّر", en: "Close", ku: "دابخە" },
  step_of: { ar: "الخطوة {n} من 3", en: "Step {n} of 3", ku: "هەنگاوی {n} لە 3" },
  // Step 1: the card
  card_title: { ar: "الكارت", en: "The card", ku: "کارتەکە" },
  to: { ar: "إلى: {name}", en: "To: {name}", ku: "بۆ: {name}" },
  from: { ar: "من: {name}", en: "From: {name}", ku: "لە: {name}" },
  card_placeholder: { ar: "اكتب رسالتك هنا", en: "Write your message here", ku: "نامەکەت لێرە بنووسە" },
  message_label: { ar: "رسالة الكارت", en: "Card message", ku: "نامەی کارت" },
  message_hint: { ar: "اكتب اللي بقلبك...", en: "Write what you feel...", ku: "ئەوەی لە دڵتدایە بنووسە..." },
  anonymous: { ar: "بدون اسمي", en: "Without my name", ku: "بەبێ ناوی من" },
  anonymous_hint: { ar: "يكتب على الكارت «{sign}»", en: "The card says “{sign}”", ku: "لەسەر کارتەکە دەنووسرێت «{sign}»" },
  next_who: { ar: "التالي: لمن؟", en: "Next: who is it for?", ku: "دواتر: بۆ کێیە؟" },
  // Step 2: the receiver
  who_title: { ar: "لمن الهدية؟", en: "Who is it for?", ku: "دیارییەکە بۆ کێیە؟" },
  recipient_name: { ar: "اسم اللي راح يستلمها", en: "Who receives it", ku: "ناوی وەرگر" },
  recipient_phone: { ar: "رقم موبايله", en: "Their mobile", ku: "مۆبایلی وەرگر" },
  governorate: { ar: "المحافظة", en: "Governorate", ku: "پارێزگا" },
  choose_governorate: { ar: "اختار المحافظة", en: "Choose a governorate", ku: "پارێزگا هەڵبژێرە" },
  address: { ar: "المنطقة والعنوان", en: "Area and address", ku: "ناوچە و ناونیشان" },
  address_hint: { ar: "مثلاً: زيونة، قرب...", en: "e.g. the area, near...", ku: "بۆ نموونە: ناوچە، نزیک..." },
  when: { ar: "يوم ووقت التوصيل", en: "Delivery day and time", ku: "ڕۆژ و کاتی گەیاندن" },
  surprise: { ar: "خليها مفاجأة", en: "Keep it a surprise", ku: "با سەرسوڕهێنەر بێت" },
  surprise_hint: { ar: "نأكد الطلب وياك إنت، مو وياه", en: "We confirm with you, never with them", ku: "تەنها لەگەڵ تۆ پشتڕاستی دەکەینەوە" },
  next_you: { ar: "التالي: منك", en: "Next: from you", ku: "دواتر: لە تۆوە" },
  need_recipient: {
    ar: "نحتاج اسم المستلم ورقمه وعنوانه حتى نوصلها.",
    en: "We need their name, number and address to deliver it.",
    ku: "ناو و ژمارە و ناونیشانی وەرگرمان پێویستە بۆ گەیاندن.",
  },
  need_when: { ar: "اختار يوم ووقت التوصيل.", en: "Choose the delivery day and time.", ku: "ڕۆژ و کاتی گەیاندن هەڵبژێرە." },
  // Step 3: the sender
  you_title: { ar: "منك", en: "From you", ku: "لە تۆوە" },
  your_name: { ar: "اسمك", en: "Your name", ku: "ناوت" },
  your_phone: { ar: "رقمك", en: "Your number", ku: "ژمارەکەت" },
  how_pay: { ar: "شلون تدفع؟", en: "How will you pay?", ku: "چۆن پارە دەدەیت؟" },
  pay_sender: { ar: "أدفع قبل بالتحويل", en: "I pay first by transfer", ku: "پێشتر بە گواستنەوە پارە دەدەم" },
  pay_sender_hint: {
    ar: "نرسلك رقم التحويل بعد ما نأكد الطلب وياك",
    en: "We send the transfer details once we confirm with you",
    ku: "دوای پشتڕاستکردنەوە لەگەڵت زانیاری گواستنەوە دەنێرین",
  },
  pay_recipient: { ar: "يدفع المستلم عند الاستلام", en: "They pay on delivery", ku: "وەرگر لە کاتی وەرگرتن پارە دەدات" },
  pay_recipient_hint: { ar: "المندوب يستلم المبلغ منه", en: "The courier collects from them", ku: "نوێنەر پارەکە لەو وەردەگرێت" },
  add_extra: { ar: "زيدها {name}", en: "Add {name}", ku: "{name} زیاد بکە" },
  added: { ar: "مضافة", en: "Added", ku: "زیادکرا" },
  delivery: { ar: "التوصيل", en: "Delivery", ku: "گەیاندن" },
  /** The delivery line when the store's free-delivery rule applies. */
  delivery_free: { ar: "مجاني", en: "Free", ku: "بەخۆڕایی" },
  /** The shop's offer the gift meets, taken off its total. */
  offer: { ar: "خصم العرض", en: "Offer", ku: "داشکاندنی ئۆفەر" },
  arrives: { ar: "يوصل", en: "Arrives", ku: "دەگات" },
  total: { ar: "المجموع", en: "Total", ku: "کۆی گشتی" },
  send: { ar: "أرسل الهدية", en: "Send the gift", ku: "دیارییەکە بنێرە" },
  sending: { ar: "دا نرسل...", en: "Sending...", ku: "دەنێردرێت..." },
  calm_sender: {
    ar: "ما تحوّل شي قبل ما نأكد الطلب وياك.",
    en: "Transfer nothing before we confirm with you.",
    ku: "هیچ مەگوازەرەوە پێش ئەوەی لەگەڵت پشتڕاستی بکەینەوە.",
  },
  calm_recipient: { ar: "المستلم يدفع بس لمن يستلم الهدية.", en: "They pay only when it arrives.", ku: "وەرگر تەنها لە کاتی گەیشتن پارە دەدات." },
  need_sender: { ar: "اكتب اسمك ورقمك حتى نأكد الطلب وياك.", en: "Add your name and number so we can confirm with you.", ku: "ناو و ژمارەکەت بنووسە بۆ پشتڕاستکردنەوە." },
  failed: { ar: "ما وصل الطلب. جرّب مرة ثانية.", en: "The order did not go through. Try again.", ku: "داواکارییەکە نەگەیشت. دووبارە هەوڵ بدەوە." },
  price_changed: {
    ar: "تغيّر سعر «{name}» إلى {price}. راجع المجموع وأرسل مرة ثانية.",
    en: "The price of {name} changed to {price}. Check the total and send again.",
    ku: "نرخی «{name}» گۆڕا بۆ {price}. کۆی گشتی بپشکنە و دووبارە بینێرە.",
  },
  extra_ended: {
    ar: "«{name}» ما بقى متوفر، وشلناه من الهدية. راجع المجموع وأرسل مرة ثانية.",
    en: "{name} is no longer available, so we took it off the gift. Check the total and send again.",
    ku: "«{name}» چیتر بەردەست نییە، بۆیە لە دیارییەکە لامانبرد. کۆی گشتی بپشکنە و دووبارە بینێرە.",
  },
  gift_unavailable: {
    ar: "هاي الهدية ما بقت متوفرة. اختار هدية ثانية.",
    en: "This gift is no longer available. Choose another one.",
    ku: "ئەم دیارییە چیتر بەردەست نییە. دیارییەکی تر هەڵبژێرە.",
  },
  // Done
  done_title: { ar: "هديتك بالطريق!", en: "Your gift is on its way!", ku: "دیارییەکەت لە ڕێگایە!" },
  done_body: {
    ar: "توصل لـ{name} {when}. نأكد الطلب وياك على {phone}.",
    en: "It reaches {name} {when}. We will confirm with you on {phone}.",
    ku: "دەگاتە {name} {when}. لەسەر {phone} لەگەڵت پشتڕاستی دەکەینەوە.",
  },
  done_body_plain: {
    ar: "توصل لـ{name}. نأكد الطلب وياك على {phone}.",
    en: "It goes to {name}. We will confirm with you on {phone}.",
    ku: "دەگاتە {name}. لەسەر {phone} لەگەڵت پشتڕاستی دەکەینەوە.",
  },
  done_duplicate: {
    ar: "هذا الطلب وصلنا قبل شوية، ما نحتاج نرسله مرة ثانية.",
    en: "We already have this order from a few minutes ago.",
    ku: "ئەم داواکارییە پێشتر گەیشتووە.",
  },
  checking: { ar: "دا نتأكد إن طلبك وصل...", en: "Checking your order arrived...", ku: "دڵنیا دەبینەوە داواکارییەکەت گەیشتووە..." },
  unconfirmed: {
    ar: "ما وصلنا جواب. لا ترسلها مرة ثانية، راسلنا حتى نتأكد.",
    en: "We got no answer. Don't send it again; message us and we will check.",
    ku: "وەڵام نەگەیشت. دووبارە مەینێرەوە، نامەمان بۆ بنێرە.",
  },
  bad_phone: {
    ar: "اكتب رقم موبايل عراقي يبدي بـ07.",
    en: "Enter an Iraqi mobile number starting 07.",
    ku: "ژمارەیەکی عێراقی بنووسە کە بە 07 دەست پێدەکات.",
  },
  ready_messages: { ar: "رسائل جاهزة", en: "Ready messages", ku: "نامەی ئامادە" },
  // The receiver's number goes to the courier, so the honest promise is who
  // calls them and when, not that nobody will.
  done_surprise: {
    ar: "ومحد يتصل بيه غير المندوب وقت التوصيل.",
    en: "Only the courier calls them, when it arrives.",
    ku: "تەنها نوێنەر لە کاتی گەیاندندا پەیوەندی پێوە دەکات.",
  },
  back_to_store: { ar: "رجوع للمتجر", en: "Back to the store", ku: "گەڕانەوە بۆ فرۆشگا" },
  order_number: { ar: "رقم الطلب {n}", en: "Order {n}", ku: "داواکاری {n}" },
  // Teaser on the home page
  write_card: { ar: "اكتب الكارت", en: "Write the card", ku: "کارتەکە بنووسە" },
} as const;

export type GiftStringKey = keyof typeof STRINGS;

export function giftString(key: GiftStringKey, locale: LocaleCode, vars?: Record<string, string | number>): string {
  const entry = STRINGS[key];
  let out: string = entry[locale] ?? entry.ar;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}
