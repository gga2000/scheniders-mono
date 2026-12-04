// The built-in note photo library: every file it names is in the
// storefront's public folder, every note the Scheniders store listed
// without a photo on 4 Dec 2026 now finds the right one, the most
// specific name wins, and an unknown note finds nothing.

import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NOTE_PHOTO_DIR, NOTE_PHOTO_FILES, libraryNotePhoto, noteWords } from "./note-photos";

const PUBLIC_DIR = new URL(`../../../../apps/storefront/public${NOTE_PHOTO_DIR}/`, import.meta.url);

describe("note photo files", () => {
  it.each(NOTE_PHOTO_FILES.map((f) => [f]))("%s is served by the storefront", (file) => {
    expect(existsSync(new URL(file, PUBLIC_DIR))).toBe(true);
  });
});

describe("noteWords", () => {
  it.each([
    ["الياسمين", ["ياسمين"]],
    ["ياسمين سامباك", ["ياسمين", "سامباك"]],
    ["الأرز", ["ارز"]],
    ["الرم", ["رم"]],
    ["الفانيليا المدغشقرية", ["فانيليا", "مدغشقريه"]],
    ["Pink Pepper", ["pink", "pepper"]],
  ])("%s → %j", (note, words) => {
    expect(noteWords(note)).toEqual(words);
  });
});

describe("libraryNotePhoto", () => {
  // Every note the Scheniders products listed without a photo (4 Dec 2026).
  it.each([
    ["خشب الصندل الهندي", "sandalwood"],
    ["الفانيليا المدغشقرية", "vanilla"],
    ["السكر البني", "brown-sugar"],
    ["خشب التفاح", "apple-wood"],
    ["زهرة الطائف", "rose-pink"],
    ["زهرة الياسمين", "jasmine"],
    ["البنفسج الفرنسي", "violet"],
    ["جيلاتو الفستق", "pistachio"],
    ["الروم الحلو", "rum"],
    ["المارشميلو", "marshmallow"],
    ["غزل البنات", "cotton-candy"],
    ["مزيج راحة الحلقوم التركي", "turkish-delight"],
    ["خشب الصندل", "sandalwood"],
    ["الغرنوقي", "geranium"],
    ["الفاوانيا البيضاء", "peony"],
    ["الياسمين", "jasmine"],
    ["التوت", "berries"],
    ["الخوخ الأبيض", "peach"],
    ["الكشمش الأسود", "blackcurrant"],
    ["الشامبين", "champagne"],
    ["المسك", "musk"],
    ["الكراميل", "caramel"],
    ["الشوكولاتة البيضاء", "white-chocolate"],
    ["البرالين", "praline"],
    ["الحليب", "milk"],
    ["اليلانغ يلانغ", "ylang-ylang"],
    ["ورق البنفسج", "violet"],
    ["النوتات الحلوة", "sugar"],
    ["التوبيروز", "tuberose"],
    ["البرقوق", "plum"],
    ["الفلفل الوردي", "pink-pepper"],
    ["اللبان", "frankincense"],
    ["الزعفران", "saffron"],
    ["ياسمين سامباك", "jasmine"],
    ["الفراولة", "strawberry"],
    ["التوت الأحمر", "berries"],
    ["الرم", "rum"],
    ["أوركيد الفانيليا", "vanilla-orchid"],
    ["الكريم بروليه", "creme-brulee"],
    ["التوابل", "spices"],
    ["الجلد", "leather"],
    ["ليكيور الكرز", "cherry"],
    ["الشاي", "tea"],
    ["الشوكولاتة الداكنة", "dark-chocolate"],
    ["البنفسج", "violet"],
    ["البردي", "papyrus"],
    ["الأخشاب الناعمة", "woods"],
    ["المسك الأبيض", "musk"],
    ["البخور", "frankincense"],
    ["اللايم", "lime"],
    ["الكركديه", "hibiscus"],
    ["الفستق", "pistachio"],
    ["الكراميل المملح", "caramel"],
    ["الهليوتروب", "heliotrope"],
    ["الكاشميران", "cashmeran"],
    ["الألدهيدات", "aldehydes"],
    ["الزبدة", "butter"],
    ["الفلفل الأسود", "black-pepper"],
    ["لبن الزبدة", "milk"],
    ["الكيك", "cake"],
    ["الكزبرة", "coriander"],
    ["العنبر الرمادي", "ambergris"],
    ["الأخشاب", "woods"],
    ["البنزوين", "benzoin"],
    ["الرقي", "watermelon"],
    ["الورد التركي", "rose-pink"],
    ["التمر", "dates"],
    ["القهوة", "coffee"],
    ["الليتشي", "lychee"],
    ["الراوند", "rhubarb"],
    ["جوزة الطيب", "nutmeg"],
    ["الفاوانيا", "peony"],
    ["بيتاليا", "rose-pink"],
    ["العسل", "honey"],
    ["اللوتس", "lotus"],
    ["الزنجبيل", "ginger"],
    ["الأوزون", "ozone"],
    ["الأعشاب", "herbs"],
    ["السرو", "cypress"],
    ["الخوخ", "peach"],
    ["النكتارين", "nectarine"],
    ["الجوافة", "guava"],
    ["الخشب الجاف", "woods"],
    ["التين", "fig"],
    ["حليب التين", "fig-milk"],
    ["التفاح الاحمر الطازج", "apple"],
  ])("%s → %s", (note, file) => {
    expect(libraryNotePhoto(note)).toBe(`${NOTE_PHOTO_DIR}/${file}.webp`);
  });

  it.each([
    ["خشب التفاح", "apple-wood", "not apple"],
    ["السكر البني", "brown-sugar", "not sugar"],
    ["حليب التين", "fig-milk", "not fig or milk"],
    ["لبن الزبدة", "milk", "not butter"],
    ["العنبر الرمادي", "ambergris", "not amber"],
    ["زهر البرتقال", "orange-blossom", "not orange"],
    ["الشوكولاتة البيضاء", "white-chocolate", "not dark chocolate"],
    ["خشب العود", "oud", "not the broad woods photo"],
  ])("the most specific name wins: %s → %s (%s)", (note, file) => {
    expect(libraryNotePhoto(note)).toBe(`${NOTE_PHOTO_DIR}/${file}.webp`);
  });

  it.each([["نوتة سرية"], [""], ["   "]])("%j finds nothing", (note) => {
    expect(libraryNotePhoto(note)).toBeNull();
  });
});
