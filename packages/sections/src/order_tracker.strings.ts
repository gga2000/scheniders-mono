// What the order tracker says: its chrome, and the short names and marks of
// the steps. Every string carries ar, en and ku (guarded by _kurdish-coverage
// via _string-tables.ts). The words for the step an order is at are the
// shop's own (order-status narratives), not these.

import type { CustomerOrderStage, TimelineStage } from "@scheniders/shared";

/** The stops' own short labels. The words for the CURRENT stage come from
 *  the merchant's narratives. */
export const STAGE_STRINGS = {
  placed: { en: "Placed", ar: "وصل الطلب", ku: "وەرگیرا" },
  awaiting_confirmation: { en: "You confirm", ar: "تأكيدك", ku: "پەسەندی تۆ" },
  confirmed: { en: "Confirmed", ar: "مؤكد", ku: "پەسەندکرا" },
  shipped: { en: "On the way", ar: "بالطريق", ku: "لە ڕێگایە" },
  delivered: { en: "Delivered", ar: "تم التسليم", ku: "گەیەندرا" },
} as const satisfies Record<TimelineStage, { en: string; ar: string; ku: string }>;

export const STAGE_ICON: Record<CustomerOrderStage, string> = {
  placed: "receipt_long",
  awaiting_confirmation: "chat",
  confirmed: "check_circle",
  shipped: "local_shipping",
  delivered: "task_alt",
  no_response: "phone_missed",
  on_hold: "pause_circle",
  returning: "undo",
  pickup: "undo",
  refunded: "payments",
  cancelled: "cancel",
};

export const TRACKER_STRINGS = {
  intro: {
    en: "Enter the phone number you ordered with. The order number is optional.",
    ar: "اكتب رقم الموبايل اللي طلبت بيه. رقم الطلب اختياري.",
    ku: "ئەو ژمارە مۆبایلەی پێی داواکاریت کردووە بنووسە. ژمارەی داواکاری ئارەزوومەندانەیە.",
  },
  /** Its first sentence, where the page asks for the phone number alone. */
  ask: {
    en: "Enter the phone number you ordered with",
    ar: "اكتب رقم الموبايل اللي طلبت بيه",
    ku: "ئەو ژمارە مۆبایلەی پێی داواکاریت کردووە بنووسە",
  },
  phone: { en: "Phone number", ar: "رقم الموبايل", ku: "ژمارەی مۆبایل" },
  orderNumber: { en: "Order number", ar: "رقم الطلب", ku: "ژمارەی داواکاری" },
  optional: { en: "optional", ar: "اختياري", ku: "ئارەزوومەندانە" },
  yourOrders: { en: "Your latest orders", ar: "آخر طلباتك", ku: "دوایین داواکارییەکانت" },
  addNumber: { en: "Have the order number? Add it", ar: "عندك رقم الطلب؟ ضيفه", ku: "ژمارەی داواکاریت هەیە؟ زیادی بکە" },
  resultsFor: { en: "Orders for", ar: "طلبات الرقم", ku: "داواکارییەکانی ژمارە" },
  change: { en: "Change", ar: "غيّر", ku: "بیگۆڕە" },
  progress: { en: "Order progress", ar: "مراحل الطلب", ku: "قۆناغەکانی داواکاری" },
  askUs: { en: "Message us on WhatsApp", ar: "راسلنا واتساب", ku: "لە واتسئاپ نامەمان بۆ بنێرە" },
  live: { en: "Updates by itself", ar: "تتجدّد وحدها", ku: "خۆی نوێ دەبێتەوە" },
  updated: { en: "Updated {time}", ar: "آخر تحديث {time}", ku: "دوایین نوێکردنەوە {time}" },
  /** Stands where the number would for an order found by phone alone. */
  placedOn: { en: "Ordered on", ar: "تاريخ الطلب", ku: "بەرواری داواکاری" },
  changed: {
    en: "Your order {number} changed: {title}",
    ar: "تغيّرت حالة طلبك {number}: {title}",
    ku: "دۆخی داواکاری {number} گۆڕا: {title}",
  },
  changedOne: {
    en: "Your order changed: {title}",
    ar: "تغيّرت حالة طلبك: {title}",
    ku: "دۆخی داواکارییەکەت گۆڕا: {title}",
  },
  /** The WhatsApp message when there is no number to send. */
  askAbout: { en: "Hi, I'm asking about my order", ar: "هلا، أسأل عن طلبي", ku: "سڵاو، دەربارەی داواکارییەکەم دەپرسم" },
  find: { en: "Find order", ar: "دوّر على طلبك", ku: "داواکاری بدۆزەرەوە" },
  searching: { en: "Searching…", ar: "دا ندوّر…", ku: "گەڕان…" },
  order: { en: "Order", ar: "رقم الطلب", ku: "ژمارەی داواکاری" },
  phoneAlone: { en: "Search with the phone alone", ar: "دوّر بالموبايل وحده", ku: "تەنها بە مۆبایل بگەڕێ" },
  lastFive: {
    en: "These are the last five orders of this number. For an older one, add its order number.",
    ar: "هاي آخر خمس طلبات بهذا الموبايل. للأقدم، ضيف رقم الطلب.",
    ku: "ئەمانە دوایین پێنج داواکاریی ئەم ژمارەیەن. بۆ کۆنتر، ژمارەی داواکاری زیاد بکە.",
  },
  // One message per failure class so the shopper knows what to change.
  errInvalid: {
    en: "Check the phone number, then try again.",
    ar: "تأكّد من رقم الموبايل وجرّب مرة ثانية.",
    ku: "ژمارەی مۆبایل بپشکنە، پاشان دووبارە هەوڵ بدەرەوە.",
  },
  errNotFound: {
    en: "No order matches those details.",
    ar: "ماكو طلب بهاي المعلومات.",
    ku: "هیچ داواکارییەک بەم زانیارییانە نەدۆزرایەوە.",
  },
  errPair: {
    en: "This phone has no order with that number.",
    ar: "ماكو طلب بهذا الرقم على هذا الموبايل.",
    ku: "ئەم مۆبایلە هیچ داواکارییەکی بەو ژمارەیە نییە.",
  },
  errRate: {
    en: "Too many tries. Wait a few minutes, then try again.",
    ar: "جرّبت هواية مرات. انتظر كم دقيقة وجرّب مرة ثانية.",
    ku: "هەوڵدانی زۆر. چەند خولەکێک چاوەڕێ بکە، پاشان دووبارە هەوڵ بدەرەوە.",
  },
  // The day's wrong guesses for this phone or address are used up: minutes
  // of waiting will not help.
  errRateDay: {
    en: "Too many tries today. Try again tomorrow.",
    ar: "جرّبت هواية مرات اليوم. جرّب مرة ثانية باجر.",
    ku: "هەوڵدانی زۆر بۆ ئەمڕۆ. سبەی دووبارە هەوڵ بدەرەوە.",
  },
  errServer: {
    en: "We couldn't connect. Try again in a moment.",
    ar: "ما كدرنا نتصل. جرّب مرة ثانية بعد شوية.",
    ku: "نەتوانرا پەیوەندی بە ڕاژەکار بکرێت. دوای کەمێک دووبارە هەوڵ بدەرەوە.",
  },
} as const;
