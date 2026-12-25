// The five yarns of the shop: the shopper sews a name in one of them and
// knits a cloth out of all of them.

import type { I18nString } from "@scheniders/shared";

export interface Thread {
  id: string;
  name: I18nString;
  /** The dye, multiplied over a photo of white yarn. */
  dye: string;
}

export const THREADS: readonly Thread[] = [
  { id: "coral", name: { ar: "مرجاني", en: "Coral", ku: "مەرجانی" }, dye: "#f2543d" },
  { id: "saffron", name: { ar: "زعفراني", en: "Saffron", ku: "زەعفەرانی" }, dye: "#f7a81b" },
  { id: "fuchsia", name: { ar: "فوشي", en: "Fuchsia", ku: "فوشی" }, dye: "#e0246f" },
  { id: "blue", name: { ar: "أزرق", en: "Blue", ku: "شین" }, dye: "#2a55b8" },
  { id: "white", name: { ar: "أبيض", en: "White", ku: "سپی" }, dye: "#fbf6ea" },
];

export const PHOTOS = "/example-products/looks/t6_ghurza";
