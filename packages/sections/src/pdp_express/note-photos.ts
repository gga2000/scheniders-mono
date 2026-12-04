// =====================================================================
// The built-in note photo library for the «بصمة العطر» card
// =====================================================================
// One square photo per fragrance note, served from the storefront's own
// public folder (apps/storefront/public/scent-notes, credits in its
// CREDITS.txt). A note the merchant has no note-card photo for takes its
// photo from here, so every product that lists «الياسمين» shows the same
// jasmine photo and nobody uploads it twice.
//
// Matching, on the shared Arabic fold (`searchTokens`):
//   - a leading «ال» is dropped from every word, so «الياسمين» and
//     «ياسمين سامباك» both hold the word «ياسمين»;
//   - an entry's name matches a note when every word of the name is a word
//     of the note («خشب الصندل» matches «خشب الصندل الهندي»);
//   - the name with the most words wins, so «خشب التفاح» beats «التفاح»
//     and «السكر البني» beats «السكر»; on a tie the earlier entry wins,
//     which is why the broad «الخشب» entry comes last.
// =====================================================================

import { searchTokens } from "@scheniders/shared";

/** Where the library's files are served on every store host. */
export const NOTE_PHOTO_DIR = "/scent-notes";

interface NotePhotoEntry {
  /** File name in NOTE_PHOTO_DIR, without `.webp`. */
  file: string;
  /** Arabic and English names a merchant writes for this note. */
  names: readonly string[];
}

const ENTRIES: readonly NotePhotoEntry[] = [
  // Citrus and fruit
  { file: "lemon", names: ["الليمون", "الحمضيات", "lemon", "citrus"] },
  { file: "lime", names: ["اللايم", "lime"] },
  { file: "bergamot", names: ["البرغموت", "bergamot"] },
  { file: "mandarin", names: ["الماندرين", "اليوسفي", "mandarin", "tangerine"] },
  { file: "orange", names: ["البرتقال", "orange"] },
  { file: "apple", names: ["التفاح", "apple"] },
  { file: "pear", names: ["الكمثرى", "pear"] },
  { file: "peach", names: ["الخوخ", "peach"] },
  { file: "nectarine", names: ["النكتارين", "nectarine"] },
  { file: "plum", names: ["البرقوق", "plum"] },
  { file: "cherry", names: ["الكرز", "cherry"] },
  { file: "strawberry", names: ["الفراولة", "strawberry"] },
  { file: "berries", names: ["التوت", "berries", "raspberry"] },
  { file: "blackcurrant", names: ["الكشمش", "الكشمش الأسود", "blackcurrant", "black currant", "cassis"] },
  { file: "fig", names: ["التين", "fig"] },
  { file: "fig-milk", names: ["حليب التين", "fig milk"] },
  { file: "guava", names: ["الجوافة", "guava"] },
  { file: "lychee", names: ["الليتشي", "lychee", "litchi"] },
  { file: "rhubarb", names: ["الراوند", "rhubarb"] },
  { file: "watermelon", names: ["الرقي", "البطيخ", "watermelon"] },
  { file: "coconut", names: ["جوز الهند", "coconut"] },
  { file: "dates", names: ["التمر", "dates"] },
  // Flowers
  { file: "rose", names: ["الورد", "الوردة", "rose"] },
  {
    file: "rose-pink",
    names: ["الطائف", "الورد التركي", "الورد الدمشقي", "الورد البلغاري", "بيتاليا", "taif rose", "damask rose"],
  },
  { file: "jasmine", names: ["الياسمين", "jasmine", "sambac"] },
  { file: "violet", names: ["البنفسج", "violet"] },
  { file: "iris", names: ["السوسن", "iris", "orris"] },
  { file: "peony", names: ["الفاوانيا", "peony"] },
  { file: "tuberose", names: ["التوبيروز", "tuberose"] },
  { file: "ylang-ylang", names: ["اليلانغ", "ylang"] },
  { file: "gardenia", names: ["الغاردينيا", "gardenia"] },
  { file: "freesia", names: ["الفريزيا", "freesia"] },
  { file: "lily-of-the-valley", names: ["زنبق الوادي", "زنابق الوادي", "lily of the valley"] },
  { file: "orange-blossom", names: ["زهر البرتقال", "النيرولي", "orange blossom", "neroli"] },
  { file: "geranium", names: ["الجيرانيوم", "الغرنوقي", "geranium"] },
  { file: "heliotrope", names: ["الهليوتروب", "heliotrope"] },
  { file: "lotus", names: ["اللوتس", "lotus"] },
  { file: "hibiscus", names: ["الكركديه", "hibiscus"] },
  { file: "vanilla-orchid", names: ["أوركيد الفانيليا", "الأوركيد", "vanilla orchid", "orchid"] },
  // Green and fresh
  { file: "mint", names: ["النعناع", "mint"] },
  { file: "herbs", names: ["الأعشاب", "herbs"] },
  { file: "cypress", names: ["السرو", "cypress"] },
  { file: "papyrus", names: ["البردي", "papyrus"] },
  { file: "moss", names: ["الطحلب", "طحلب الشجر", "moss", "oakmoss"] },
  { file: "tea", names: ["الشاي", "tea"] },
  { file: "ozone", names: ["الأوزون", "النوتات البحرية", "ozone", "marine", "aquatic"] },
  { file: "aldehydes", names: ["الألدهيدات", "ألدهيدات", "aldehydes"] },
  { file: "champagne", names: ["الشامبين", "الشمبانيا", "champagne"] },
  // Spices
  { file: "cardamom", names: ["الهيل", "cardamom"] },
  { file: "cinnamon", names: ["القرفة", "الدارسين", "cinnamon"] },
  { file: "nutmeg", names: ["جوزة الطيب", "nutmeg"] },
  { file: "ginger", names: ["الزنجبيل", "ginger"] },
  { file: "saffron", names: ["الزعفران", "saffron"] },
  { file: "coriander", names: ["الكزبرة", "coriander"] },
  { file: "pink-pepper", names: ["الفلفل الوردي", "pink pepper"] },
  { file: "black-pepper", names: ["الفلفل الأسود", "black pepper"] },
  { file: "spices", names: ["التوابل", "البهارات", "spices"] },
  // Sweet and gourmand
  { file: "vanilla", names: ["الفانيليا", "الفانيلا", "vanilla"] },
  { file: "tonka", names: ["التونكا", "tonka"] },
  { file: "sugar", names: ["السكر", "النوتات الحلوة", "sugar"] },
  { file: "brown-sugar", names: ["السكر البني", "brown sugar"] },
  { file: "caramel", names: ["الكراميل", "caramel"] },
  { file: "praline", names: ["البرالين", "praline"] },
  { file: "honey", names: ["العسل", "honey"] },
  { file: "cocoa", names: ["الكاكاو", "cocoa", "cacao"] },
  { file: "dark-chocolate", names: ["الشوكولاتة", "الشوكولاتة الداكنة", "chocolate", "dark chocolate"] },
  { file: "white-chocolate", names: ["الشوكولاتة البيضاء", "white chocolate"] },
  { file: "almond-chocolate", names: ["شوكولا اللوز", "شوكولاتة اللوز", "almond chocolate"] },
  { file: "almonds", names: ["اللوز", "almond"] },
  { file: "sugared-almond", names: ["اللوز السكري", "sugared almond"] },
  { file: "hazelnut", names: ["البندق", "hazelnut"] },
  { file: "pistachio", names: ["الفستق", "pistachio"] },
  { file: "milk", names: ["الحليب", "لبن الزبدة", "milk", "buttermilk"] },
  { file: "milk-cream", names: ["الكريمة", "كريمة الحليب", "cream"] },
  { file: "whipped-cream", names: ["الكريمة المخفوقة", "whipped cream"] },
  { file: "butter", names: ["الزبدة", "butter"] },
  { file: "cake", names: ["الكيك", "الكعك", "cake"] },
  { file: "creme-brulee", names: ["الكريم بروليه", "creme brulee"] },
  { file: "marshmallow", names: ["المارشميلو", "marshmallow"] },
  { file: "cotton-candy", names: ["غزل البنات", "cotton candy"] },
  { file: "turkish-delight", names: ["راحة الحلقوم", "الحلقوم", "turkish delight"] },
  { file: "rum", names: ["الروم", "الرم", "rum"] },
  { file: "coffee", names: ["القهوة", "coffee"] },
  // Woods, resins and musks
  { file: "sandalwood", names: ["الصندل", "خشب الصندل", "sandalwood"] },
  { file: "cedar", names: ["الأرز", "خشب الأرز", "cedar", "cedarwood"] },
  { file: "apple-wood", names: ["خشب التفاح", "apple wood", "applewood"] },
  { file: "oud", names: ["العود", "oud", "agarwood"] },
  { file: "vetiver", names: ["الفيتيفر", "vetiver"] },
  { file: "patchouli", names: ["الباتشولي", "patchouli"] },
  { file: "cashmeran", names: ["الكاشميران", "cashmeran"] },
  { file: "amber", names: ["العنبر", "amber"] },
  { file: "ambergris", names: ["العنبر الرمادي", "ambergris"] },
  { file: "ambroxan", names: ["الأمبروكسان", "ambroxan"] },
  { file: "frankincense", names: ["اللبان", "البخور", "frankincense", "incense", "olibanum"] },
  { file: "benzoin", names: ["البنزوين", "benzoin"] },
  { file: "leather", names: ["الجلد", "leather"] },
  { file: "musk", names: ["المسك", "musk"] },
  // Broadest last: it only wins when nothing more specific names the note.
  { file: "woods", names: ["الخشب", "الأخشاب", "wood", "woods"] },
];

const ARTICLE = "ال";

/** A note's words for library matching: the shared fold, then a leading
 *  «ال» off every word longer than the article itself plus one letter. */
export function noteWords(text: string): string[] {
  return searchTokens(text).map((w) => (w.length > ARTICLE.length + 1 && w.startsWith(ARTICLE) ? w.slice(ARTICLE.length) : w));
}

const INDEX: readonly { url: string; words: readonly string[] }[] = ENTRIES.flatMap((e) =>
  e.names.map((name) => ({ url: `${NOTE_PHOTO_DIR}/${e.file}.webp`, words: noteWords(name) })),
);

/** Every file the library points at, for the test that each one exists. */
export const NOTE_PHOTO_FILES: readonly string[] = ENTRIES.map((e) => `${e.file}.webp`);

/** The library photo that names this note most specifically, or null. */
export function libraryNotePhoto(note: string): string | null {
  const words = new Set(noteWords(note));
  let best: { url: string; size: number } | null = null;
  for (const { url, words: wanted } of INDEX) {
    if (wanted.length === 0 || !wanted.every((w) => words.has(w))) continue;
    if (!best || wanted.length > best.size) best = { url, size: wanted.length };
  }
  return best?.url ?? null;
}
