// =====================================================================
// Booking strings — the small fixed words of the Booking pieces (T10)
// =====================================================================
// Used by the booking hero chip, the service, staff and time pickers, the
// booking bar and its confirm sheet, the info tiles and the product page's
// "book this". Every label a merchant edits is a section prop; these are
// only the words around them. Every key has ar, en and ku.
// =====================================================================

import type { DayPart, LocaleCode } from "@scheniders/shared";

const STRINGS = {
  next_free: { ar: "أقرب وكت فاضي", en: "Next free time", ku: "نزیکترین کاتی بەتاڵ" },
  next_none: { ar: "ماكو وكت فاضي هالأيام", en: "No free time in the coming days", ku: "لەم ڕۆژانەدا کاتی بەتاڵ نییە" },
  book_it: { ar: "احجزه", en: "Book it", ku: "بیگرە" },
  loading_times: { ar: "دا نحسب الأوقات...", en: "Working out the times...", ku: "کاتەکان دەژمێرین..." },
  load_failed: { ar: "ما كدرنا نجيب الأوقات. حدّث الصفحة.", en: "We could not load the times. Refresh the page.", ku: "نەمانتوانی کاتەکان بهێنین. پەڕەکە نوێ بکەرەوە." },

  services_heading: { ar: "شتحتاج اليوم؟", en: "What do you need today?", ku: "ئەمڕۆ چیت پێویستە؟" },
  services_sub: { ar: "تكدر تختار أكثر من خدمة", en: "You can pick more than one", ku: "دەتوانیت زیاتر لە یەک هەڵبژێریت" },
  minutes: { ar: "{n} دقيقة", en: "{n} min", ku: "{n} خولەک" },
  nothing_yet: { ar: "ما اخترت شي بعد", en: "Nothing picked yet", ku: "هێشتا هیچت هەڵنەبژاردووە" },
  one_service: { ar: "خدمة وحدة", en: "1 service", ku: "1 خزمەتگوزاری" },
  two_services: { ar: "خدمتين", en: "2 services", ku: "2 خزمەتگوزاری" },
  n_services: { ar: "{n} خدمات", en: "{n} services", ku: "{n} خزمەتگوزاری" },
  pick_service: { ar: "اختار {name}", en: "Choose {name}", ku: "{name} هەڵبژێرە" },

  staff_heading: { ar: "ويّا منو؟", en: "With whom?", ku: "لەگەڵ کێ؟" },
  staff_sub: { ar: "إذا ما يهمك، نختار اللي فاضي", en: "If you don't mind, we pick whoever is free", ku: "ئەگەر گرنگ نییە، ئەوەی بەتاڵە هەڵدەبژێرین" },
  anyone: { ar: "أي واحد فاضي", en: "Anyone free", ku: "هەر کەسێکی بەتاڵ" },
  soonest: { ar: "أسرع موعد", en: "Soonest time", ku: "زووترین کات" },
  does_all: { ar: "كل الخدمات", en: "All services", ku: "هەموو خزمەتگوزارییەکان" },

  when_heading: { ar: "يا يوم ويا ساعة؟", en: "Which day and time?", ku: "کام ڕۆژ و کام کات؟" },
  when_sub: { ar: "الأوقات تنحسب على طول خدماتك", en: "Times are worked out from how long your services take", ku: "کاتەکان بەپێی درێژی خزمەتگوزارییەکانت دەژمێردرێن" },
  when_fits: { ar: "تطلع بس الأوقات اللي تكفي {n} دقيقة", en: "Only times with {n} free minutes show", ku: "تەنها ئەو کاتانە دەردەکەون کە {n} خولەکیان تێدا بەتاڵە" },
  today: { ar: "اليوم", en: "Today", ku: "ئەمڕۆ" },
  tomorrow: { ar: "باجر", en: "Tomorrow", ku: "سبەی" },
  closed: { ar: "عطلة", en: "Closed", ku: "داخراوە" },
  full: { ar: "مليان", en: "Full", ku: "پڕە" },
  n_times: { ar: "{n} فاضي", en: "{n} free", ku: "{n} کات" },
  pick_day: { ar: "اختار يوم حتى تشوف الأوقات.", en: "Pick a day to see the times.", ku: "ڕۆژێک هەڵبژێرە بۆ بینینی کاتەکان." },
  day_full: { ar: "هذا اليوم مليان لهالخدمات. جرّب يوم ثاني.", en: "This day is full for these services. Try another day.", ku: "ئەم ڕۆژە بۆ ئەم خزمەتگوزارییانە پڕە. ڕۆژێکی تر تاقی بکەرەوە." },
  free: { ar: "فاضي", en: "Free", ku: "بەتاڵ" },
  booked: { ar: "محجوز", en: "Booked", ku: "گیراوە" },
  time_booked: { ar: "{time} محجوز", en: "{time} is booked", ku: "{time} گیراوە" },
  morning: { ar: "الصبح", en: "Morning", ku: "بەیانی" },
  afternoon: { ar: "الظهر", en: "Afternoon", ku: "نیوەڕۆ" },
  evening: { ar: "المسا", en: "Evening", ku: "ئێوارە" },
  no_hours: { ar: "المحل بعده ما حدد أوقات الدوام.", en: "The shop has not set its opening hours yet.", ku: "دووکانەکە هێشتا کاتی کارکردنی دیاری نەکردووە." },

  pick_time: { ar: "اختار وكت", en: "Pick a time", ku: "کاتێک هەڵبژێرە" },
  book: { ar: "احجز", en: "Book", ku: "بیگرە" },
  confirm_title: { ar: "تأكيد الموعد", en: "Confirm the booking", ku: "دڵنیاکردنەوەی کاتەکە" },
  with_anyone: { ar: "ويّا أول واحد فاضي", en: "With whoever is free first", ku: "لەگەڵ یەکەم کەسی بەتاڵ" },
  with_name: { ar: "ويّا {name}", en: "With {name}", ku: "لەگەڵ {name}" },
  pay_there: { ar: "تدفع بالمحل", en: "You pay at the shop", ku: "لە دووکانەکە پارە دەدەیت" },
  your_name: { ar: "اسمك", en: "Your name", ku: "ناوت" },
  name_hint: { ar: "الاسم", en: "Name", ku: "ناو" },
  your_phone: { ar: "رقم الموبايل", en: "Mobile number", ku: "ژمارەی مۆبایل" },
  notes: { ar: "ملاحظة (اختياري)", en: "A note (optional)", ku: "تێبینی (ئارەزوومەندانە)" },
  confirm: { ar: "ثبّت الموعد", en: "Confirm the booking", ku: "کاتەکە جێگیر بکە" },
  sending: { ar: "دا نثبّت...", en: "Booking...", ku: "جێگیر دەکەین..." },
  checking: { ar: "دا نتأكد من الحجز...", en: "Checking the booking...", ku: "دڵنیا دەبینەوە..." },
  pay_calm: { ar: "ما تدفع شي هسه. الدفع بالمحل بعد الخدمة.", en: "Nothing to pay now. You pay at the shop after the service.", ku: "ئێستا هیچ پارە نادەیت. دوای خزمەتگوزارییەکە لە دووکان پارە دەدەیت." },
  need_name: { ar: "اكتب اسمك حتى نعرفك.", en: "Write your name so we know you.", ku: "ناوت بنووسە بۆ ئەوەی بتناسین." },
  bad_phone: { ar: "اكتب رقم موبايل عراقي صحيح (07XX XXX XXXX).", en: "Enter a valid Iraqi mobile number (07XX XXX XXXX).", ku: "ژمارەیەکی دروستی مۆبایلی عێراقی بنووسە (07XX XXX XXXX)." },
  failed: { ar: "ما كدرنا نثبّت الحجز. جرّب مرة ثانية.", en: "It did not book. Try again.", ku: "نەگیرا. دووبارە هەوڵ بدەرەوە." },
  unconfirmed: {
    ar: "ما وصلنا جواب. دوس مرة ثانية حتى نتأكد إذا انحجز، ما راح ينحجز مرتين.",
    en: "We got no answer. Tap again to check whether it booked; it will never book twice.",
    ku: "وەڵاممان وەرنەگرت. دووبارە دابگرە بۆ دڵنیابوون، هەرگیز دوو جار ناگیرێت.",
  },
  taken_title: { ar: "هذا الوكت راح", en: "That time just went", ku: "ئەو کاتە ڕۆیشت" },
  taken_body: { ar: "واحد ثاني حجزه قبلك بشوية. هاي أقرب الأوقات الفاضية:", en: "Someone booked it moments before you. These are the nearest free times:", ku: "کەسێکی تر کەمێک پێش تۆ گرتی. ئەمانە نزیکترین کاتە بەتاڵەکانن:" },
  taken_none: { ar: "ماكو وكت فاضي قريب لهالخدمات. جرّب يوم ثاني.", en: "No free time soon for these services. Try another day.", ku: "بۆ ئەم خزمەتگوزارییانە کاتی بەتاڵی نزیک نییە. ڕۆژێکی تر تاقی بکەرەوە." },
  done_title: { ar: "موعدك محجوز", en: "You're booked", ku: "کاتەکەت گیرا" },
  done_name: { ar: "موعدك محجوز يا {name}", en: "You're booked, {name}", ku: "{name}، کاتەکەت گیرا" },
  done_body: { ar: "صوّر التذكرة حتى تبقى عندك. إذا تريد تغيّر أو تلغي، راسل المحل.", en: "Screenshot the ticket to keep it. To change or cancel, message the shop.", ku: "وێنەی بلیتەکە بگرە. بۆ گۆڕین یان هەڵوەشاندنەوە نامە بۆ دووکان بنێرە." },
  back_to_shop: { ar: "رجوع للمحل", en: "Back to the shop", ku: "گەڕانەوە بۆ دووکان" },
  close: { ar: "إغلاق", en: "Close", ku: "دابخە" },
  ticket: { ar: "تذكرة الموعد", en: "Booking ticket", ku: "بلیتی کاتەکە" },

  tile_pay: { ar: "الدفع بالمحل", en: "Pay at the shop", ku: "پارەدان لە دووکان" },
  tile_pay_sub: { ar: "ما تدفع شي هسه", en: "Nothing to pay now", ku: "ئێستا هیچ پارە نادەیت" },
  tile_change: { ar: "تغيير أو إلغاء", en: "Change or cancel", ku: "گۆڕین یان هەڵوەشاندنەوە" },
  tile_change_sub: { ar: "راسلنا قبل الموعد بـ{time}", en: "Message us {time} before", ku: "{time} پێش کاتەکە نامەمان بۆ بنێرە" },
  tile_message: { ar: "راسلنا", en: "Message us", ku: "نامە بنێرە" },
  hours_heading: { ar: "أوقات الدوام", en: "Opening hours", ku: "کاتی کارکردن" },
  hours_minutes: { ar: "{n} دقيقة", en: "{n} minutes", ku: "{n} خولەک" },
  hours_hour: { ar: "ساعة", en: "1 hour", ku: "1 کاتژمێر" },
  hours_two: { ar: "ساعتين", en: "2 hours", ku: "2 کاتژمێر" },
  hours_n: { ar: "{n} ساعات", en: "{n} hours", ku: "{n} کاتژمێر" },

  book_this: { ar: "احجز هالخدمة", en: "Book this service", ku: "ئەم خزمەتگوزارییە بگرە" },
  pdp_pay: { ar: "تختار الوكت بالخطوة الجاية، والدفع بالمحل.", en: "Pick the time next; you pay at the shop.", ku: "لە هەنگاوی داهاتوودا کات هەڵدەبژێریت، پارەدان لە دووکانە." },
  change_whatsapp: { ar: "مرحبا، عندي حجز وأريد أغيّره أو ألغيه.", en: "Hello, I have a booking I want to change or cancel.", ku: "سڵاو، کاتێکم گرتووە و دەمەوێت بیگۆڕم یان هەڵیبوەشێنمەوە." },
} as const;

export type BookingStringKey = keyof typeof STRINGS;

export function bookingString(key: BookingStringKey, locale: LocaleCode, vars?: Record<string, string | number>): string {
  const entry = STRINGS[key];
  let out: string = entry[locale] ?? entry.ar;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

/** «الصبح» / «الظهر» / «المسا» for a part of the day. */
export function dayPartWord(part: DayPart, locale: LocaleCode): string {
  return bookingString(part, locale);
}

/** «خدمة وحدة» / «خدمتين» / «3 خدمات». */
export function servicesCount(n: number, locale: LocaleCode): string {
  if (n === 1) return bookingString("one_service", locale);
  if (n === 2) return bookingString("two_services", locale);
  return bookingString("n_services", locale, { n });
}

/** A notice in words: «ساعة», «ساعتين», «3 ساعات», «45 دقيقة». */
export function noticeWords(minutes: number, locale: LocaleCode): string {
  if (minutes % 60 !== 0) return bookingString("hours_minutes", locale, { n: minutes });
  const h = minutes / 60;
  if (h === 1) return bookingString("hours_hour", locale);
  if (h === 2) return bookingString("hours_two", locale);
  return bookingString("hours_n", locale, { n: h });
}
