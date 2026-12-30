import type { Product } from "../types";

/** Unicode's left-to-right mark: it has no width and is never seen. */
const MARK = "\u200e";

/** A name as it is shown. The plus of «كفر Samsung S25+» belongs to no
 *  language, so in a line that reads from the right it jumps to the other side
 *  («+Samsung S25»); the mark after it keeps it with its word. For names on the
 *  screen only: the cart takes the mark out again (`plainName`). */
export function keepPlus(name: string): string {
  return name.replace(/([A-Za-z0-9]\++)(?![A-Za-z0-9+\u200e])/g, `$1${MARK}`);
}

/** The name as the merchant wrote it. */
export function plainName(name: string): string {
  return name.replaceAll(MARK, "");
}

/** The name a product card shows: the merchant's short public name
 *  (products.display_name) when set, else the full marketing name. The full
 *  name stays the image alt and the SEO title; a card only has two lines,
 *  and «عطر برسيفيرون الفاخر من باريس كورنر للرجال» was cut to «...». */
export function cardName(product: Pick<Product, "name" | "display_name">): string {
  return keepPlus(product.display_name?.trim() || product.name);
}

/** Words that count or measure what the number before them says, as shops
 *  here write them. A model number belongs to the word before it instead
 *  («بلايستيشن 5 سليم»), so only these are held. */
const UNITS = [
  // How long, how heavy, how much it holds.
  "[اإأ]ن[شجچ]", "بوصة", "عقدة", "سم", "ملم", "مم", "متر", "م", "قدم", "غرام", "غم", "كيلو", "كيلوغرام", "كغم", "كغ", "طن", "لتر", "مل",
  "inch(?:es)?", "cm", "mm", "m", "ft", "kg", "g", "l", "ml",
  // How strong, how fast, how much it stores.
  "واط", "فولت", "[اأ]مبير", "ملي", "حصان", "هرتز", "هيرتز", "نيوتن", "كيكا", "كيكابايت", "كيغا", "غيغا", "جيجا", "جيجابايت", "تيرا", "ميكا", "ميجا", "بكسل",
  "k?w", "v", "m?ah", "hz", "[mgt]b", "mp",
  // How many.
  "قطع", "قطعة", "حبة", "حبات", "عيون", "رفوف", "طبقات", "سرعات", "شفرات", "[اأ]شخاص", "لون", "[اأ]لوان", "ساعة", "ساعات", "دقيقة", "يوم", "[اأ]يام",
  "pcs?", "pieces", "colou?rs", "hours", "days",
  // In Kurdish.
  "ئینچ", "پارچە", "دانە", "لیتر", "کیلۆ", "گرام", "مەتر", "وات", "ڤۆڵت", "گیگا", "گیگابایت",
].join("|");
const NUMBER = "[\\d\u0660-\u0669]+(?:[.,\u066b][\\d\u0660-\u0669]+)?";
const HELD = new RegExp(`(^|\\s)${NUMBER}(?: (?:في|in|x|×) ${NUMBER})?(?: (?:${UNITS}))*(?=\\s|$)`, "gi");

/** A number keeps the word it counts on its own line: «27 انش», «3 في 1»,
 *  "256 GB". The balanced lines of a large title used to part the two. */
export const keepUnits = (name: string): string =>
  name.replace(HELD, (all: string, before: string) => before + all.slice(before.length).replace(/ /g, "\u00a0"));
