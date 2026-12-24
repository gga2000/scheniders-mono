// =====================================================================
// Sections dressed for their picture in the editor's "add section" window
// =====================================================================
// A section straight from the library has no photos yet, and a few have no
// content, so it would draw grey boxes or nothing. For the picture only, the
// empty photo spots take the shop's own photos in turn, and the sections
// that are nothing without content of their own get a little. Adding the section adds it as
// the library has it: none of this reaches the shop's page.
// =====================================================================

import type { I18nString, SectionInstance } from "@scheniders/shared";

const PHOTO_FIELD = /(^|_)(image|photo|bg_image|background_image|accent_image)_url$/;

/** Optional photo fields a section's defaults leave out altogether. */
const PHOTO_OF: Record<string, string> = {
  hero_image: "image_url",
  hero_color_block: "image_url",
  scroll_story: "image_url",
  about_block: "image_url",
  brand_story: "accent_image_url",
  founder_note: "photo_url",
  shop_the_look: "image_url",
};

type Fields = Record<string, unknown>;

export interface SampleProduct {
  id: string;
  photo: string;
}

const say = (ar: string, en: string, ku: string): I18nString => ({ ar, en, ku });

const NAMES = [say("زينب علي", "Zainab Ali", "زەینەب عەلی"), say("حسن كريم", "Hassan Kareem", "حەسەن کەریم")];
const PRAISE = [
  say("وصلني بسرعة ومثل الصورة بالضبط.", "Arrived fast and just like the photo.", "زوو گەیشت و وەک وێنەکە بوو."),
  say("التغليف حلو والجودة ممتازة.", "Lovely packing, great quality.", "پێچانەوەی جوان و کوالێتی باشە."),
];

/** What a section holds that is nothing without content of its own. */
function contentFor(type: string, products: readonly SampleProduct[]): Fields | null {
  const photos = (n: number): string[] =>
    products.length === 0 ? [] : Array.from({ length: n }, (_, i) => products[i % products.length].photo);
  switch (type) {
    case "instagram_grid":
      return { columns: 3, items: photos(6).map((image_url) => ({ image_url })) };
    case "hero_stories":
      return { items: photos(3).map((image_url) => ({ image_url })) };
    case "logo_strip":
      return { layout: "grid", logos: photos(4).map((image_url, i) => ({ name: String(i + 1), image_url })) };
    case "founder_note":
      return {
        quote_i18n: say("كل طلب يطلع من عدنا كأنه إلنا.", "Every order leaves as if it were ours.", "هەموو داواکارییەک وەک هی خۆمان دەنێرین."),
        founder_name_i18n: NAMES[0],
        founder_role_i18n: say("صاحبة المتجر", "Founder", "خاوەنی فرۆشگا"),
      };
    case "press_quotes":
      return {
        items: PRAISE.map((quote_i18n, i) => ({ outlet_name: i === 0 ? "Baghdad Weekly" : "Erbil Style", quote_i18n })),
      };
    case "testimonials_carousel":
      return {
        items: PRAISE.map((quote_i18n, i) => ({
          author_name: NAMES[i].ar,
          rating: 5,
          quote_i18n,
          verified: true,
        })),
      };
    case "numbers_stat_strip":
      return {
        items: [
          { value: "18", label_i18n: say("محافظة", "Governorates", "پارێزگا") },
          { value: "24", label_i18n: say("ساعة", "Hours", "کاتژمێر") },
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

export function dressForPicture(section: SectionInstance, products: readonly SampleProduct[]): SectionInstance {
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
  return { ...section, base: { ...base, ...contentFor(section.type, turned) } };
}
