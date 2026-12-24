import { countAr, formatCount, SHOPS_AR, type ArabicCount } from "@/lib/format";
import type { Translate } from "@/lib/console-lang";

const CHANGES_AR: ArabicCount = { one: "تغيير", two: "تغييرين", few: "تغييرات" };

/** "1 shop", "21 shops"; "متجر"، "متجرين"، "3 متاجر"، "21 متجر". */
export function shopCount(n: number, t: Translate): string {
  return t(`${formatCount(n)} ${n === 1 ? "shop" : "shops"}`, countAr(n, SHOPS_AR));
}

/** "1 change", "3 changes"; "تغيير"، "تغييرين"، "3 تغييرات". */
export function changeCount(n: number, t: Translate): string {
  return t(`${formatCount(n)} ${n === 1 ? "change" : "changes"}`, countAr(n, CHANGES_AR));
}
