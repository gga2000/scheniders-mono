import type { LocaleCode } from "@scheniders/shared";
import type { Category } from "../../../types";

export function categoryName(c: Category, locale: LocaleCode): string {
  return (locale === "en" ? c.name_en : c.name_ar) || c.name;
}
