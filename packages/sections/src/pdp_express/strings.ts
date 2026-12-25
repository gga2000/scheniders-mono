// Chrome strings for the pdp_direct_order express layout (generic UI text,
// never merchant claims — those come from props). Every entry carries ar,
// en and ku — guarded by _kurdish-coverage, like the classic STRINGS.

export const EXPRESS_STRINGS = {
  formTitle: {
    en: "Start with your mobile number",
    ar: "اكتب رقم موبايلك ونكمل طلبك",
    ku: "ژمارەی مۆبایلەکەت بنووسە و داواکارییەکەت تەواو دەکەین",
  },
  phoneShort: {
    en: "The number is short: {count} of 11 digits",
    ar: "الرقم ناقص: {count} من 11 رقم",
    ku: "ژمارەکە کەمە: {count} لە 11 ژمارە",
  },
  phoneLong: {
    en: "The number is too long: Iraqi mobiles are 11 digits",
    ar: "الرقم أطول من اللازم: رقم الموبايل العراقي 11 رقم",
    ku: "ژمارەکە زۆر درێژە: مۆبایلی عێراقی 11 ژمارەیە",
  },
  phonePrefix: {
    en: "Iraqi mobile numbers start with 07",
    ar: "رقم الموبايل العراقي يبدي بـ 07",
    ku: "ژمارەی مۆبایلی عێراقی بە 07 دەست پێدەکات",
  },
  phoneOperator: {
    en: "Check the number: it should start 075, 077, 078 or 079",
    ar: "تأكد من الرقم: لازم يبدي بـ 075 أو 077 أو 078 أو 079",
    ku: "ژمارەکە بپشکنە: دەبێت بە 075، 077، 078 یان 079 دەست پێبکات",
  },
  brandLabel: { en: "Brand:", ar: "الشركة:", ku: "براند:" },
  men: { en: "Men", ar: "رجالي", ku: "پیاوان" },
  women: { en: "Women", ar: "نسائي", ku: "ئافرەتان" },
  unisex: { en: "Unisex", ar: "للجنسين", ku: "بۆ هەردووکیان" },
  greeting: { en: "Welcome, {name}", ar: "هلا {name}، نوّرتنا", ku: "بەخێربێیت {name}" },
  addressPrompt: { en: "Where should we deliver?", ar: "وين نوصّلها إلك؟", ku: "بۆ کوێی بگەیەنین؟" },
  addressPromptNamed: {
    en: "Where should we deliver, {name}?",
    ar: "وين نوصّلها إلك يا {name}؟",
    ku: "{name}، بۆ کوێی بگەیەنین؟",
  },
  phoneNextHint: {
    en: "Once the number is complete, we'll ask your name and address",
    ar: "بعد ما تكمل الرقم نسألك عن اسمك وعنوانك",
    ku: "کە ژمارەکەت تەواو کرد، ناو و ناونیشانت دەپرسین",
  },
  nameLabel: { en: "Your name", ar: "اسمك", ku: "ناوت" },
  phoneLabel: { en: "Phone number", ar: "رقم الموبايل", ku: "ژمارەی مۆبایل" },
  phoneHint: { en: "WhatsApp preferred", ar: "يفضّل عليه واتساب", ku: "واتسئاپ پەسەندترە" },
  governorateLabel: { en: "Governorate", ar: "المحافظة", ku: "پارێزگا" },
  addressLabel: { en: "Area and street", ar: "المنطقة والشارع", ku: "ناوچە و شەقام" },
  addressPlaceholder: {
    en: "e.g. Mansour, 14th Ramadan street",
    ar: "مثل: المنصور، شارع 14 رمضان",
    ku: "نموونە: مەنسوور، شەقامی ١٤ی ڕەمەزان",
  },
  landmarkLabel: { en: "Nearest landmark", ar: "أقرب نقطة دالة", ku: "نزیکترین شوێنی ناسراو" },
  optional: { en: "optional", ar: "اختياري", ku: "ئارەزوومەندانە" },
  landmarkPlaceholder: {
    en: "e.g. next to the Al-Rafidain bank",
    ar: "مثل: قرب مصرف الرافدين",
    ku: "نموونە: نزیک بانکی ڕافیدەین",
  },
  notesLabel: { en: "Order notes", ar: "ملاحظات على الطلب", ku: "تێبینی لەسەر داواکاری" },
  notesPlaceholder: {
    en: "e.g. call before delivery, gift wrap",
    ar: "مثل: اتصلوا قبل التوصيل، تغليف هدية",
    ku: "نموونە: پێش گەیاندن پەیوەندی بکەن",
  },
  hideFields: { en: "Hide the details", ar: "إخفاء التفاصيل", ku: "وردەکارییەکان بشارەوە" },
  showFields: { en: "Show the details", ar: "إظهار التفاصيل", ku: "وردەکارییەکان پیشان بدە" },
  addAltPhone: { en: "Add a backup number", ar: "ضيف رقم ثاني للاحتياط", ku: "ژمارەیەکی یەدەگ زیاد بکە" },
  altPhoneLabel: { en: "Backup number", ar: "رقم ثاني", ku: "ژمارەی یەدەگ" },
  quantity: { en: "Quantity", ar: "الكمية", ku: "بڕ" },
  payment: { en: "Payment", ar: "الدفع", ku: "پارەدان" },
  cashOnDelivery: { en: "Cash on delivery", ar: "كاش عند الاستلام", ku: "پارەدان لە کاتی وەرگرتن" },
  // payment_tag "statement": the payment method as plain text.
  paymentStatement: { en: "Payment: {method}", ar: "الدفع: {method}", ku: "پارەدان: {method}" },
  soon: { en: "Soon", ar: "قريباً", ku: "بەم زووانە" },
  qi_card: { en: "Qi Card", ar: "كي كارد", ku: "کی کارد" },
  zain_cash: { en: "Zain Cash", ar: "زين كاش", ku: "زەین کاش" },
  discount: { en: "OFF", ar: "خصم", ku: "داشکاندن" },
  priceSr: {
    en: "Price {new}, struck price {old}",
    ar: "السعر {new}، والسعر المشطوب {old}",
    ku: "نرخ {new}، نرخی پێشوو {old}",
  },
  youSave: { en: "You save {amount}", ar: "توفّر {amount}", ku: "{amount} پاشەکەوت دەکەیت" },
  onQty: { en: "on {count} pieces", ar: "على {count} قطع", ku: "لەسەر {count} دانە" },
  delivery: { en: "Delivery", ar: "التوصيل", ku: "گەیاندن" },
  deliveryFreeEverywhere: {
    en: "Free to every governorate",
    ar: "مجاني لكل المحافظات",
    ku: "بەخۆڕایی بۆ هەموو پارێزگاکان",
  },
  deliveryFree: { en: "Free", ar: "مجاني", ku: "بەخۆڕایی" },
  // show_arrival_day: the receipt's expected-arrival row ({date}: weekday,
  // day and month, Baghdad time).
  // orders_proof "week": {count} is the store's real 7-day order count.
  ordersWeekOne: { en: "1 order this week", ar: "طلب واحد هذا الأسبوع", ku: "1 داواکاری ئەم هەفتەیە" },
  ordersWeekTwo: { en: "2 orders this week", ar: "طلبين هذا الأسبوع", ku: "2 داواکاری ئەم هەفتەیە" },
  ordersWeekFew: { en: "{count} orders this week", ar: "{count} طلبات هذا الأسبوع", ku: "{count} داواکاری ئەم هەفتەیە" },
  ordersWeekMany: { en: "{count} orders this week", ar: "{count} طلب هذا الأسبوع", ku: "{count} داواکاری ئەم هەفتەیە" },
  arrivalRow: { en: "Expected arrival", ar: "الوصول المتوقع", ku: "گەیشتنی چاوەڕوانکراو" },
  arrivalToday: { en: "Today, {date}", ar: "اليوم، {date}", ku: "ئەمڕۆ، {date}" },
  arrivalTomorrow: { en: "Tomorrow, {date}", ar: "باجر، {date}", ku: "سبەی، {date}" },
  deliveryPending: { en: "Choose governorate", ar: "اختار المحافظة", ku: "پارێزگا هەڵبژێرە" },
  savingsRow: { en: "Your saving", ar: "توفيرك", ku: "پاشەکەوتەکەت" },
  /** The shop's offer the order meets ("each at 25,000 from 2 pieces"). */
  offerRow: { en: "Offer", ar: "خصم العرض", ku: "داشکاندنی ئۆفەر" },
  referralRow: { en: "Friend's code", ar: "خصم رمز صديقك", ku: "داشکاندنی کۆدی هاوڕێ" },
  pointsRow: { en: "Your points", ar: "خصم نقاطك", ku: "داشکاندنی خاڵەکانت" },
  creditRow: { en: "Your credit", ar: "رصيدك من المتجر", ku: "باڵانسەکەت" },
  pointsEarn: { en: "This order earns you {points}", ar: "هذا الطلب يعطيك {points}", ku: "ئەم داواکارییە {points}ت پێدەدات" },
  pointsHaveAsk: { en: "Points from an earlier order?", ar: "عندك نقاط من طلب سابق؟", ku: "خاڵت هەیە لە داواکارییەکی پێشوو؟" },
  pointsOrderField: { en: "Earlier order number", ar: "رقم طلب سابق", ku: "ژمارەی داواکارییەکی پێشوو" },
  pointsBalance: { en: "You have {points}", ar: "عندك {points}", ku: "{points}ت هەیە" },
  pointsUse: { en: "Use them", ar: "استعملها", ku: "بەکاریان بهێنە" },
  pointsUndo: { en: "Don't use", ar: "لا تستعملها", ku: "بەکاریان مەهێنە" },
  pointsRule: {
    en: "Added when it is delivered. Every {points} = {amount} off your next order",
    ar: "تنضاف لما يوصلك الطلب. كل {points} = خصم {amount} بطلبك الجاي",
    ku: "کاتێک دەگات زیاد دەکرێت. هەر {points} = {amount} داشکاندن لە داواکاری داهاتوو",
  },
  totalPlain: { en: "Total", ar: "المجموع", ku: "کۆی گشتی" },
  whatsapp: { en: "Order on WhatsApp", ar: "اطلب عبر واتساب", ku: "لە ڕێگەی واتسئاپەوە داوا بکە" },
  whatsappShort: { en: "WhatsApp", ar: "واتساب", ku: "واتسئاپ" },
  scrollHint: {
    en: "Scroll down to finish your order",
    ar: "انزل لتحت حتى تكمل طلبك",
    ku: "بۆ خوارەوە بڕۆ تاکو داواکارییەکەت تەواو بکەیت",
  },
  morePhotos: { en: "See {count} photos", ar: "شوف {count} صور", ku: "{count} وێنە ببینە" },
  photoOf: { en: "Photo {n} of {total}", ar: "صورة {n} من {total}", ku: "وێنەی {n} لە {total}" },
  reviews: { en: "{count} reviews", ar: "{count} تقييم", ku: "{count} هەڵسەنگاندن" },
  // `formatCount` forms of the review count (identity_rating
  // "summary_link"). Kurdish resolves through the Arabic plural rules.
  reviewCountOne: { en: "{count} review", ar: "تقييم واحد", ku: "یەک هەڵسەنگاندن" },
  reviewCountTwo: { en: "{count} reviews", ar: "تقييمين", ku: "{count} هەڵسەنگاندن" },
  reviewCountFew: { en: "{count} reviews", ar: "{count} تقييمات", ku: "{count} هەڵسەنگاندن" },
  reviewCountMany: { en: "{count} reviews", ar: "{count} تقييم", ku: "{count} هەڵسەنگاندن" },
  sizeMl: { en: "{n} ml", ar: "{n} مل", ku: "{n} مل" },
  aboutScent: { en: "About the scent", ar: "عن العطر", ku: "دەربارەی بۆنەکە" },
  readMore: { en: "Read more", ar: "اقرأ المزيد", ku: "زیاتر بخوێنەوە" },
  readLess: { en: "Show less", ar: "أقل", ku: "کەمتر" },
  trustListLabel: { en: "Our promises", ar: "وعودنا إلك", ku: "بەڵێنەکانمان بۆت" },
  // promise_layout "band" (F01). Row 2 without free delivery reuses `delivery`.
  promiseListLabel: {
    en: "What you get with your order",
    ar: "شنو تحصل ويا طلبك",
    ku: "چی وەردەگریت لەگەڵ داواکارییەکەت",
  },
  // A row title, like row 1's and row 3's: no full stop.
  freeDeliveryTitle: { en: "Delivery is free", ar: "التوصيل مجاني", ku: "گەیاندن بەخۆڕاییە" },
  termsLink: { en: "Terms", ar: "الشروط", ku: "مەرجەکان" },
  saveNumber: { en: "Save our number", ar: "احفظ رقمنا", ku: "ژمارەکەمان پاشەکەوت بکە" },
  // After «احفظ رقمنا». None of them says the contact was saved: the page
  // cannot know.
  numberSaveHint: {
    en: "Save it as “{name}” on the screen that opened — if nothing opened, save the number by hand",
    ar: "احفظه باسم «{name}» من الشاشة اللي انفتحت — إذا ما انفتحت، احفظ الرقم يدوياً",
    ku: "بە ناوی «{name}» لەو پەڕەیەی کرایەوە پاشەکەوتی بکە — ئەگەر هیچ نەکرایەوە، ژمارەکە بە دەست پاشەکەوت بکە",
  },
  numberCopiedHint: {
    en: "Number copied — save it as “{name}”",
    ar: "نسخنا الرقم — احفظه باسم «{name}»",
    ku: "ژمارەکەمان کۆپی کرد — بە ناوی «{name}» پاشەکەوتی بکە",
  },
  numberManualHint: {
    en: "Save the number by hand as “{name}”",
    ar: "احفظ الرقم يدوياً باسم «{name}»",
    ku: "ژمارەکە بە دەست بە ناوی «{name}» پاشەکەوت بکە",
  },
  clockAria: {
    en: "{label} {h} hours {m} minutes",
    ar: "{label} {h} ساعة و{m} دقيقة",
    ku: "{label} {h} کاتژمێر و {m} خولەک",
  },
  scentJourney: { en: "The scent journey", ar: "رحلة العطر", ku: "گەشتی بۆنەکە" },
  // Phase hints beside the merchant's own pyramid labels. They name the
  // phase, never a duration — no per-product timing is claimed.
  stageHintTop: { en: "the moment you spray", ar: "أول ما ترشه", ku: "هەر کە دەیپرژێنیت" },
  stageHintHeart: { en: "once it settles", ar: "بعد ما يهدى", ku: "کە ئارام بووەوە" },
  stageHintBase: { en: "what stays with you", ar: "اللي يبقى عليك", ku: "ئەوەی لەسەرت دەمێنێتەوە" },
  noteSep: { en: ", ", ar: "، ", ku: "، " },
  notesListLabel: { en: "Scent notes", ar: "مكونات العطر", ku: "پێکهاتەکانی بۆنەکە" },
  // scent_layout "card" (F07): the «بصمة العطر» card.
  scentEyebrow: { en: "Scent profile", ar: "بصمة العطر", ku: "ناسنامەی بۆن" },
  stayInCustomerWords: {
    en: "Staying power, in a customer’s words",
    ar: "الثبات، بكلام زبون",
    ku: "مانەوەی بۆن، بە قسەی کڕیارێک",
  },
  scentStory: { en: "The scent’s story", ar: "قصة العطر", ku: "چیرۆکی بۆنەکە" },
  meterValue: { en: "{value} of {max}", ar: "{value} من {max}", ku: "{value} لە {max}" },
  // Feel bars: the heading over the two-ended bars, and each bar's spoken
  // form ({low}/{high}: the ends, {value}/{max}: where it sits).
  feelTitle: { en: "How it feels", ar: "شلون تحسّه", ku: "چۆن هەستی پێدەکەیت" },
  feelBarLabel: {
    en: "Between {low} and {high}: {value} of {max}",
    ar: "بين {low} و{high}: {value} من {max}",
    ku: "لە نێوان {low} و {high}: {value} لە {max}",
  },
  feelSummary: { en: "In short", ar: "بالمختصر", ku: "بە کورتی" },
  closeSheet: { en: "Close", ar: "إغلاق", ku: "داخستن" },
  // add_to_cart (slice 1g): the cart tile beside the submit, and the line
  // under the order buttons once a tap has put the perfume in the cart.
  addToCart: { en: "Add to cart", ar: "أضف للسلة", ku: "خستنە سەبەتە" },
  // {count}: how many of this line the cart holds after the add.
  addedToCart: {
    en: "Added to cart · {count} in your cart",
    ar: "انضافت للسلة · {count} بالسلة",
    ku: "خرایە سەبەتەکەوە · {count} لە سەبەتەکەدا",
  },
  // A tap with the most that can be ordered (stock or max_qty) already in
  // the cart: nothing is added.
  cartAtMax: {
    en: "Your cart already has the most you can order",
    ar: "بسلتك أقصى كمية تكدر تطلبها",
    ku: "سەبەتەکەت زۆرترین بڕی تێدایە کە دەتوانیت داوای بکەیت",
  },
  viewCart: { en: "View cart", ar: "شوف السلة", ku: "سەبەتەکە ببینە" },
  // Offer cards (offer_cards): one card per real price break.
  offerTitle: { en: "How many do you want?", ar: "كم واحد تريد؟", ku: "چەند دانەت دەوێت؟" },
  offerOne: { en: "1 piece", ar: "قطعة وحدة", ku: "1 دانە" },
  offerMany: { en: "{count} pieces", ar: "{count} قطع", ku: "{count} دانە" },
  offerEach: { en: "{price} each", ar: "القطعة بـ {price}", ku: "هەر دانەیەک {price}" },
  offerSaves: { en: "Save {amount}", ar: "توفّر {amount}", ku: "{amount} پاشەکەوت دەکەیت" },
  // Deal poster (deal_spotlight): the dated deal drawn as one sale poster.
  dealBefore: { en: "Was", ar: "كان", ku: "پێشتر" },
  dealEndsIn: { en: "Deal ends in", ar: "العرض يخلص بعد", ku: "ئۆفەرەکە کۆتایی دێت دوای" },
  dealDays: { en: "days", ar: "يوم", ku: "ڕۆژ" },
  dealHours: { en: "hrs", ar: "ساعة", ku: "کاتژمێر" },
  dealMinutes: { en: "min", ar: "دقيقة", ku: "خولەک" },
  dealSeconds: { en: "sec", ar: "ثانية", ku: "چرکە" },
  dealClockAria: {
    en: "{label} {d} days {h} hours {m} minutes",
    ar: "{label} {d} يوم و{h} ساعة و{m} دقيقة",
    ku: "{label} {d} ڕۆژ و {h} کاتژمێر و {m} خولەک",
  },
} as const;

export type ExpressStringKey = keyof typeof EXPRESS_STRINGS;
