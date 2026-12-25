// The words of the address box (address-box.tsx) and of the forms that own one.
// Only the label, the day and an empty box speak of the shopper's own address:
// the rest also asks where a gift goes.

import type { I18nString } from "@scheniders/shared";

export const ADDRESS_STRINGS = {
  label: { en: "Your address", ar: "عنوانك", ku: "ناونیشانەکەت" },
  // The mark after the colon holds it at the end of its line: an empty box draws its text left to right.
  placeholder: {
    en: "Write it the way you tell the driver:\nBaghdad, Karrada, near Hurriya Square",
    ar: "اكتبه مثل ما تكوله للمندوب:\u200f\nبغداد، الكرادة، قرب ساحة الحرية",
    ku: "وەک چۆن بە شۆفێرەکە دەڵێیت بینووسە:\u200f\nهەولێر، عەنکاوە، نزیک کڵێسا",
  },
  governorate: { en: "Governorate", ar: "المحافظة", ku: "پارێزگا" },
  change: { en: "Change", ar: "غيّره", ku: "بیگۆڕە" },
  arrives: { en: "Arrives: {day}", ar: "يوصلك {day}", ku: "{day} دەگات" },
  looking: { en: "Finding your area…", ar: "دا ندوّر منطقتك…", ku: "بەدوای ناوچەکەتدا دەگەڕێین…" },
  whereIs: { en: "Which governorate is {area} in?", ar: "{area} بأي محافظة؟", ku: "{area} لە کام پارێزگایە؟" },
  where: { en: "Which governorate?", ar: "بأي محافظة؟", ku: "لە کام پارێزگایە؟" },
  inSeveral: { en: "There is more than one. Pick it once.", ar: "موجود بأكثر من وحدة، اختار مرة وحدة.", ku: "لە زیاتر لە یەکێکدا هەیە، یەک جار هەڵیبژێرە." },
  /** Our list has one, and there may be others. */
  mayBeSeveral: { en: "Pick it so the order goes to the right city.", ar: "اختارها حتى نوصّل الطلب صح.", ku: "هەڵیبژێرە تا داواکارییەکە بە دروستی بگات." },
  other: { en: "Another", ar: "غيرها", ku: "هی تر" },
  pick: { en: "Choose the governorate", ar: "اختار المحافظة", ku: "پارێزگا هەڵبژێرە" },
  /** What an order cannot go without. */
  missing: { en: "Write your address.", ar: "اكتب عنوانك.", ku: "ناونیشانەکەت بنووسە." },
  short: { en: "Add the area and the nearest landmark.", ar: "كمّل العنوان: المنطقة وأقرب نقطة.", ku: "ناونیشانەکە تەواو بکە: ناوچە و نزیکترین شوێن." },
  governorateMissing: { en: "Choose the governorate.", ar: "اختار المحافظة.", ku: "پارێزگا هەڵبژێرە." },
} satisfies Record<string, I18nString>;
