// =====================================================================
// Sections dressed for their picture in the editor's "add section" window
// =====================================================================
// A section straight from the library has no photos yet, and a few have no
// content, so it would draw grey boxes or nothing. For the picture only, the
// empty photo spots take the shop's own photos in turn, and the sections that
// are nothing without content of their own get a little, made up, with no
// promise a shop may not keep. Adding the section adds it as the library has
// it: none of this reaches the shop's page.
// =====================================================================

import { resolveI18n, type I18nString, type LocaleCode, type SectionInstance } from "@scheniders/shared";

const PHOTO_FIELD = /(^|_)(image|photo|bg_image|background_image|accent_image)_url$/;

/** Optional photo fields a section's defaults leave out altogether. */
const PHOTO_OF: Record<string, string> = {
  hero_image: "image_url",
  hero_color_block: "image_url",
  scroll_story: "image_url",
  about_block: "image_url",
  brand_story: "accent_image_url",
  shop_the_look: "image_url",
};

type Fields = Record<string, unknown>;

export interface SampleProduct {
  id: string;
  photo: string;
}

interface WithPhotos {
  id: string;
  image_url?: string | null;
  images?: string[];
}

/** The shop's products that have a photo. While none has, they borrow those of
 *  the examples for its kind of shop. */
export function sampleProducts(own: readonly WithPhotos[], examples: readonly WithPhotos[]): SampleProduct[] {
  const pictured = (list: readonly WithPhotos[]): SampleProduct[] =>
    list.flatMap((p) => {
      const photo = p.image_url || p.images?.[0];
      return photo ? [{ id: p.id, photo }] : [];
    });
  const samples = pictured(own);
  if (samples.length > 0) return samples;
  return pictured(examples).map((e, i) => ({ id: own[i % own.length]?.id ?? e.id, photo: e.photo }));
}

const drawing = (width: number, height: number, shapes: string): string =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="#a39a8e">${shapes}</svg>`,
  )}`;

/** Someone's portrait, and some shops' marks: nobody's in particular. */
const PORTRAIT = drawing(
  160,
  160,
  '<path fill="#ece5da" d="M0 0h160v160H0z"/><circle cx="80" cy="66" r="30"/><path d="M24 160c4-36 28-52 56-52s52 16 56 52z"/>',
);
const MARKS = ['<circle cx="24" cy="24" r="18"/>', '<path d="M24 5l21 38H3z"/>', '<path d="M24 3l21 21-21 21L3 24z"/>', '<rect x="7" y="7" width="34" height="34" rx="10"/>'].map(
  (shape) => drawing(140, 48, `${shape}<rect x="56" y="17" width="80" height="14" rx="7"/>`),
);

const say = (ar: string, en: string, ku: string): I18nString => ({ ar, en, ku });

const NAMES = [say("زينب علي", "Zainab Ali", "زەینەب عەلی"), say("حسن كريم", "Hassan Kareem", "حەسەن کەریم")];
const PRAISE = [
  say("وصلني بسرعة ومثل الصورة بالضبط.", "Arrived fast and just like the photo.", "زوو گەیشت و وەک وێنەکە بوو."),
  say("التغليف حلو والجودة ممتازة.", "Lovely packing, great quality.", "پێچانەوەکەی جوانە و کوالێتییەکەی باشە."),
];

const PRESS = [
  say("من أحلى المتاجر اللي شفناها.", "One of the nicest shops we have seen.", "یەکێکە لە جوانترین ئەو فرۆشگایانەی بینیومانن."),
  say("اختيارات حلوة وطلب سهل.", "Lovely picks, easy to order from.", "هەڵبژاردنی جوان و داواکردنی ئاسان."),
];
const OUTLET = say("اسم المجلة", "Magazine name", "ناوی گۆڤار");

/** What a section holds that is nothing without content of its own. */
function contentFor(type: string, products: readonly SampleProduct[], locale: LocaleCode): Fields | null {
  const photos = (n: number): string[] =>
    products.length === 0 ? [] : Array.from({ length: n }, (_, i) => products[i % products.length].photo);
  switch (type) {
    case "instagram_grid":
      return { columns: 3, items: photos(6).map((image_url) => ({ image_url })) };
    case "hero_stories":
      return { items: photos(3).map((image_url) => ({ image_url })) };
    case "logo_strip":
      return { layout: "grid", logos: MARKS.map((image_url, i) => ({ name: String(i + 1), image_url })) };
    case "founder_note":
      return {
        quote_i18n: say("كل طلب يطلع من عدنا كأنه إلنا.", "Every order leaves as if it were ours.", "هەموو داواکارییەک وەک هی خۆمان دەنێرین."),
        founder_name_i18n: NAMES[0],
        founder_role_i18n: say("صاحبة المتجر", "Founder", "خاوەنی فرۆشگا"),
        photo_url: PORTRAIT,
      };
    case "press_quotes":
      return { items: PRESS.map((quote_i18n) => ({ outlet_name: resolveI18n(OUTLET, locale), quote_i18n })) };
    case "html_embed":
      return { html: '<p style="margin:0;padding:48px;text-align:center;font:700 64px monospace;color:#a39a8e">&lt;/&gt;</p>', height_px: 180 };
    case "testimonials_carousel":
      return {
        items: PRAISE.map((quote_i18n, i) => ({
          author_name: resolveI18n(NAMES[i], locale),
          rating: 5,
          quote_i18n,
          verified: true,
        })),
      };
    case "numbers_stat_strip":
      return {
        items: [
          { value: "18", label_i18n: say("محافظة", "Governorates", "پارێزگا") },
          { value: "500+", label_i18n: say("زبون", "Customers", "کڕیار") },
          { value: "100%", label_i18n: say("أصلي", "Original", "ڕەسەن") },
        ],
      };
    case "countdown_card":
      return { target_iso: new Date(Date.now() + (2 * 24 + 14) * 3_600_000).toISOString() };
    case "scroll_story":
      return {
        steps: [
          { title_i18n: say("اختار اللي يعجبك", "Pick what you like", "ئەوەی حەزت لێیە هەڵبژێرە"), image_url: photos(1)[0] ?? "", tint: "accent" },
          { title_i18n: say("يوصلك لباب البيت", "It comes to your door", "دەگاتە بەر دەرگات"), image_url: photos(2)[1] ?? "", tint: "secondary" },
        ],
      };
    case "shop_the_look":
      return {
        hotspots: products.slice(0, 2).map((p, i) => ({ product_id: p.id, x: 34 + i * 30, y: 40 + i * 22 })),
      };
    default:
      return null;
  }
}

export function dressForPicture(
  section: SectionInstance,
  products: readonly SampleProduct[],
  locale: LocaleCode,
): SectionInstance {
  // Each kind of section starts at another photo, so the cards differ.
  let next = [...section.type].reduce((sum, c) => sum + c.charCodeAt(0), 0);
  const from = products.length > 0 ? next % products.length : 0;
  const turned = [...products.slice(from), ...products.slice(0, from)];
  const photo = (): string => products[next++ % products.length].photo;
  const dress = (value: unknown, key: string, list: string): unknown => {
    if (Array.isArray(value)) return value.map((v) => dress(v, "", key));
    if (value !== null && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, dress(v, k, list)]));
    }
    const isPhoto = PHOTO_FIELD.test(key) || (key === "url" && list === "images");
    return isPhoto && value === "" && products.length > 0 ? photo() : value;
  };
  const base = dress(section.base, "", "") as Fields;
  const field = PHOTO_OF[section.type];
  if (field && !base[field] && products.length > 0) base[field] = photo();
  return { ...section, base: { ...base, ...contentFor(section.type, turned, locale) } };
}
