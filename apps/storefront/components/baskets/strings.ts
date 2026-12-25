import type { I18nString } from "@scheniders/shared";

// Every word of the basket pages, in the store's Iraqi voice
// (app/shopper-voice.test.ts holds it to that).

export const S = {
  // The receipt
  delivery: { ar: "التوصيل", en: "Delivery", ku: "گەیاندن" },
  when: { ar: "وقت التوصيل", en: "Delivery time", ku: "کاتی گەیاندن" },
  free: { ar: "مجاني", en: "Free", ku: "بەخۆڕایی" },
  discount: { ar: "الخصم", en: "Discount", ku: "داشکاندن" },
  atDoor: { ar: "تدفع عند الباب", en: "You pay at the door", ku: "لەبەر دەرگا پارە دەدەیت" },
  total: { ar: "المجموع", en: "Total", ku: "کۆی گشتی" },
  paid: { ar: "مدفوع", en: "Paid", ku: "پارەی دراوە" },

  // A basket the shop's team sent (/b/<code>)
  ready: { ar: "سلتك جاهزة", en: "Your basket is ready", ku: "سەبەتەکەت ئامادەیە" },
  writeAddress: { ar: "بس اكتب عنوانك واطلبها.", en: "Just write your address and order it.", ku: "تەنها ناونیشانەکەت بنووسە و داوای بکە." },
  writeDetails: { ar: "بس اكتب معلوماتك واطلبها.", en: "Just write your details and order it.", ku: "تەنها زانیارییەکانت بنووسە و داوای بکە." },
  allThere: { ar: "كلشي جاهز، بس اضغط واطلبها.", en: "Everything is there, just tap to order it.", ku: "هەموو شتێک ئامادەیە، تەنها داوای بکە." },
  order: { ar: "اطلبها", en: "Order it", ku: "داوای بکە" },
  onlyLeft: { ar: "بقى منها {n} بس", en: "Only {n} left", ku: "تەنها {n} ماوە" },
  soldOut: { ar: "خلصت، شلناها من السلة", en: "Sold out, we took it off", ku: "تەواو بوو، لە سەبەتەکە لامان برد" },
  changed: { ar: "تغيّر شي بسلتك. شوف المجموع واضغط مرة ثانية.", en: "Something in your basket changed. Look at the total and tap again.", ku: "شتێک لە سەبەتەکەت گۆڕا. سەیری کۆی گشتی بکە و دووبارە کرتە بکە." },

  // The same link when there is nothing to order
  mine: { ar: "طلبت هاي السلة", en: "You ordered this basket", ku: "ئەم سەبەتەیەت داوا کردووە" },
  mineBody: { ar: "تكدر تشوف وين وصل طلبك.", en: "You can see where your order is.", ku: "دەتوانیت ببینیت داواکارییەکەت گەیشتووەتە کوێ." },
  mineAction: { ar: "شوف طلبك", en: "See your order", ku: "داواکارییەکەت ببینە" },
  ordered: { ar: "هاي السلة انطلبت", en: "This basket was ordered", ku: "ئەم سەبەتەیە داوا کراوە" },
  orderedBody: { ar: "طلبها واصلنا. إذا تحتاج شي أو مو إنت اللي طلبتها، راسلنا.", en: "We have the order. If you need anything, or it wasn't you who ordered it, message us.", ku: "داواکارییەکەمان پێ گەیشتووە. ئەگەر شتێکت پێویستە یان تۆ داوات نەکردووە، نامەمان بۆ بنێرە." },
  ended: { ar: "خلص وقت هاي السلة", en: "This basket's time is over", ku: "کاتی ئەم سەبەتەیە تەواو بوو" },
  endedBody: { ar: "السلال تبقى {days} أيام حتى تبقى الأسعار صحيحة. راسلنا ونجددها إلك.", en: "A basket stays for {days} days, so its prices stay right. Message us and we'll renew it for you.", ku: "سەبەتەکان {days} ڕۆژ دەمێننەوە تا نرخەکان ڕاست بن. نامەمان بۆ بنێرە و بۆت نوێی دەکەینەوە." },
  gone: { ar: "خلصت القطع اللي بسلتك", en: "What was in your basket sold out", ku: "ئەوەی لە سەبەتەکەتدا بوو تەواو بوو" },
  goneBody: { ar: "راسلنا ونشوفلك بديل.", en: "Message us and we'll find you something like it.", ku: "نامەمان بۆ بنێرە، شتێکی هاوشێوەت بۆ دەدۆزینەوە." },
  message: { ar: "راسلنا على واتساب", en: "Message us on WhatsApp", ku: "لە واتسئاپ نامەمان بۆ بنێرە" },
  store: { ar: "شوف المتجر", en: "See the store", ku: "فرۆشگاکە ببینە" },

  // What the customer's own message to the shop opens with
  sayOrder: { ar: "هلا، أريد أطلب هاي السلة:", en: "Hi, I'd like to order this basket:", ku: "سڵاو، دەمەوێت ئەم سەبەتەیە داوا بکەم:" },
  sayRenew: { ar: "هلا، خلص وقت سلتي. تكدرون تجددوها؟", en: "Hi, my basket's time is over. Can you renew it?", ku: "سڵاو، کاتی سەبەتەکەم تەواو بوو. دەتوانن نوێی بکەنەوە؟" },
  sayOther: { ar: "هلا، خلصت القطع اللي بسلتي. شنو البديل؟", en: "Hi, what was in my basket sold out. What do you have like it?", ku: "سڵاو، ئەوەی لە سەبەتەکەمدا بوو تەواو بوو. چی هاوشێوەتان هەیە؟" },
  sayAbout: { ar: "هلا، عندي سؤال عن هاي السلة:", en: "Hi, I have a question about this basket:", ku: "سڵاو، پرسیارێکم هەیە لەسەر ئەم سەبەتەیە:" },
} satisfies Record<string, I18nString>;
